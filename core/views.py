from django.contrib.auth import authenticate, get_user_model, logout
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.cache import cache
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from rest_framework import generics, permissions, status, viewsets, exceptions
from rest_framework.authentication import SessionAuthentication, TokenAuthentication
from rest_framework.authtoken.models import Token
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated, IsAuthenticatedOrReadOnly
from rest_framework.response import Response
from rest_framework.views import APIView
from datetime import timedelta

from .matching import (
    MatchingValidationError,
    preview_match,
    recommend_replacement,
    requirement_snapshot,
    run_match,
    validate_study_requirements,
)
from .models import (
    Allocation,
    Application,
    Availability,
    Consent,
    MatchingRun,
    Participant,
    RequirementChange,
    Study,
    StudySession,
)
from .serializers import (
    AllocationSerializer,
    ApplicationSerializer,
    AvailabilitySerializer,
    ConsentSerializer,
    MatchingRunRequestSerializer,
    MatchingRunSerializer,
    ParticipantSerializer,
    RegisterSerializer,
    RequirementChangeSerializer,
    RequirementUpdateSerializer,
    StudySerializer,
    StudySessionSerializer,
)

NOT_OWNER = "You do not own this record."
User = get_user_model()
MAX_FAILED_ATTEMPTS = 5
LOCKOUT_SECONDS = 900

class ExpiringTokenAuthentication(TokenAuthentication):
    TOKEN_TTL = timedelta(hours=24) 
    def authenticate_credentials(self, key):
        user, token = super().authenticate_credentials(key)
        if token.created < timezone.now() - self.TOKEN_TTL:
            token.delete()
            raise exceptions.AuthenticationFailed('Token has expired.')
        return (user, token)
AUTHENTICATION_CLASSES = [ExpiringTokenAuthentication, SessionAuthentication]

def participant_of(request):
    """The Participant profile of whoever is logged in, or None."""
    return getattr(request.user, 'participant', None)


def require_participant(request):
    p = participant_of(request)
    if p is None:
        raise ValidationError("Your account has no participant profile.")
    return p


def _require_study_owner(study, user):
    if not user.is_authenticated or study.researcher_id != user.id:
        raise PermissionDenied('Only the study researcher can modify or review this study.')


class IsAdminUserRole(permissions.BasePermission):
    def has_permission(self, request, view):
        return bool(
            request.user.is_authenticated
            and request.user.role == User.Role.ADMIN
        )


class IsApprovedResearcherOrParticipant(permissions.BasePermission):
    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if (
            getattr(user, 'role', None) == User.Role.RESEARCHER
            and not getattr(user, 'is_approved', False)
        ):
            return False
        return True


class PendingResearchersListview(generics.ListAPIView):
    authentication_classes = AUTHENTICATION_CLASSES
    permission_classes = [IsAdminUserRole]
    serializer_class = RegisterSerializer

    def get_queryset(self):
        return User.objects.filter(
            role=User.Role.RESEARCHER,
            is_approved=False,
        )


class ApproveResearcherView(generics.UpdateAPIView):
    authentication_classes = AUTHENTICATION_CLASSES
    permission_classes = [IsAdminUserRole]
    queryset = User.objects.filter(role=User.Role.RESEARCHER)
    lookup_field = 'id'

    def patch(self, request, *args, **kwargs):
        researcher = get_object_or_404(
            self.get_queryset(),
            id=kwargs.get('id'),
        )
        researcher.is_approved = True
        researcher.save(update_fields=['is_approved'])
        return Response({
            'message': f'Researcher {researcher.username} has been approved successfully.'
        })


class StudyViewSet(viewsets.ModelViewSet):
    """Researchers manage their own studies; everyone can browse open ones."""
    queryset = Study.objects.all().order_by('-created_at')
    serializer_class = StudySerializer
    authentication_classes = AUTHENTICATION_CLASSES
    permission_classes = [IsAuthenticated, IsApprovedResearcherOrParticipant]

    def get_queryset(self):
        qs = Study.objects.all().order_by('-created_at')
        if self.request.query_params.get('mine') == '1':
            return qs.filter(researcher=self.request.user)
        return qs.filter(Q(status='open') | Q(researcher=self.request.user))

    def perform_create(self, serializer):
        serializer.save(researcher=self.request.user)

    def perform_update(self, serializer):
        study = self.get_object()
        _require_study_owner(study, self.request.user)
        previous = requirement_snapshot(study)
        updated = serializer.save()
        current = requirement_snapshot(updated)
        requirement_fields = (
            'eligibility_criteria', 'total_participants', 'experience_target'
        )
        if any(previous[field] != current[field] for field in requirement_fields):
            RequirementChange.objects.create(
                study=updated,
                changed_by=self.request.user,
                previous_requirements=previous,
                new_requirements=current,
            )

    def perform_destroy(self, instance):
        _require_study_owner(instance, self.request.user)
        instance.delete()

    @action(detail=True, methods=['post'], url_path='matching/run')
    def matching_run(self, request, pk=None):
        study = self.get_object()
        _require_study_owner(study, request.user)
        request_serializer = MatchingRunRequestSerializer(data=request.data)
        request_serializer.is_valid(raise_exception=True)
        try:
            run = run_match(
                study,
                request.user,
                request_serializer.validated_data['algorithm'],
            )
        except MatchingValidationError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(
            MatchingRunSerializer(run).data,
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=['get'], url_path='matching/results')
    def matching_results(self, request, pk=None):
        study = self.get_object()
        _require_study_owner(study, request.user)
        latest_run = study.matching_runs.first()
        allocations = study.allocations.filter(
            status__in=('suggested', 'confirmed')
        ).select_related(
            'participant', 'session', 'matching_run'
        ).order_by('session__starts_at', 'allocation_id')
        return Response({
            'study_id': study.study_id,
            'latest_run': (
                MatchingRunSerializer(latest_run).data if latest_run else None
            ),
            'allocations': AllocationSerializer(allocations, many=True).data,
        })

    @action(detail=True, methods=['get'], url_path='matching/history')
    def matching_history(self, request, pk=None):
        study = self.get_object()
        _require_study_owner(study, request.user)
        return Response({
            'matching_runs': MatchingRunSerializer(
                study.matching_runs.prefetch_related(
                    'allocations__participant', 'allocations__session'
                ),
                many=True,
            ).data,
            'requirement_changes': RequirementChangeSerializer(
                study.requirement_changes.all(),
                many=True,
            ).data,
        })

    @action(detail=True, methods=['get'], url_path='matching/compare')
    def matching_compare(self, request, pk=None):
        study = self.get_object()
        _require_study_owner(study, request.user)
        try:
            return Response({
                'optimizer': preview_match(study, 'optimizer'),
                'fcfs': preview_match(study, 'fcfs'),
            })
        except MatchingValidationError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['patch'], url_path='matching/requirements')
    @transaction.atomic
    def matching_requirements(self, request, pk=None):
        study = self.get_object()
        _require_study_owner(study, request.user)
        request_serializer = RequirementUpdateSerializer(data=request.data)
        request_serializer.is_valid(raise_exception=True)
        previous = requirement_snapshot(study)
        changed_fields = []
        for field in (
            'eligibility_criteria', 'total_participants', 'experience_target'
        ):
            if field in request_serializer.validated_data:
                setattr(study, field, request_serializer.validated_data[field])
                changed_fields.append(field)
        try:
            validate_study_requirements(study)
        except MatchingValidationError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        study.save(update_fields=changed_fields)
        change = RequirementChange.objects.create(
            study=study,
            changed_by=request.user,
            previous_requirements=previous,
            new_requirements=requirement_snapshot(study),
            reason=request_serializer.validated_data.get('reason', ''),
        )
        return Response({
            'study': StudySerializer(study).data,
            'change': RequirementChangeSerializer(change).data,
        })


class StudySessionViewSet(viewsets.ModelViewSet):
    """Sessions belong to a study; only that study's researcher may touch them."""
    queryset = StudySession.objects.all().order_by('starts_at', 'session_id')
    serializer_class = StudySessionSerializer
    authentication_classes = AUTHENTICATION_CLASSES
    permission_classes = [IsAuthenticatedOrReadOnly]

    def get_queryset(self):
        qs = StudySession.objects.all().order_by('starts_at', 'session_id')
        if self.request.user.is_authenticated:
            return qs.filter(Q(study__status='open') | Q(study__researcher=self.request.user))
        return qs.filter(study__status='open')

    def perform_create(self, serializer):
        _require_study_owner(serializer.validated_data['study'], self.request.user)
        serializer.save()

    def perform_update(self, serializer):
        session = self.get_object()
        _require_study_owner(session.study, self.request.user)
        new_study = serializer.validated_data.get('study', session.study)
        _require_study_owner(new_study, self.request.user)
        serializer.save()

    def perform_destroy(self, instance):
        _require_study_owner(instance.study, self.request.user)
        instance.delete()


class ParticipantViewSet(viewsets.ModelViewSet):
    """A participant sees and edits only their own profile."""
    queryset = Participant.objects.all()
    serializer_class = ParticipantSerializer
    authentication_classes = AUTHENTICATION_CLASSES
    permission_classes = [IsAuthenticated]
    http_method_names = ['get', 'patch', 'delete', 'head', 'options']

    def get_queryset(self):
        user = self.request.user
        if self.request.method in permissions.SAFE_METHODS:
            return Participant.objects.filter(Q(user=user) | Q(applications__study__researcher=user)).distinct().order_by('participant_id')
        return Participant.objects.filter(user=user).order_by('participant_id')

    def perform_create(self, serializer):
        if getattr(self.request.user, 'role', None) == 'researcher':
            raise PermissionDenied("Researchers cannot create participant profiles.")
        serializer.save(user=self.request.user)

    def perform_update(self, serializer):
        if serializer.instance.user != self.request.user:
            raise PermissionDenied(NOT_OWNER)
        serializer.save()

    def perform_destroy(self, instance):
        if instance.user != self.request.user:
            raise PermissionDenied(NOT_OWNER)
        instance.delete()


class AvailabilityViewSet(viewsets.ModelViewSet):
    queryset = Availability.objects.all()
    serializer_class = AvailabilitySerializer
    authentication_classes = AUTHENTICATION_CLASSES
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        queryset = Availability.objects.all().order_by('availability_id')
        user = self.request.user
        if getattr(user, 'is_staff', False) or getattr(user, 'role', None) == 'admin':
            return queryset
        if participant_of(self.request) is not None:
            return queryset.filter(participant__user=user)
        if getattr(user, 'role', None) == 'researcher':
            if self.action == 'list':
                return queryset.filter(
                    participant__applications__study__researcher=user
                ).distinct()
            return queryset
            return queryset.filter(
                participant__applications__study__researcher=user
            ).distinct()
        return queryset.none()

    def perform_create(self, serializer):
        p = participant_of(self.request)
        if p is not None:
            serializer.save(participant=p)
        else:
            serializer.save()

    def perform_update(self, serializer):
        owner = serializer.instance.participant.user
        if owner is not None and owner != self.request.user:
            raise PermissionDenied(NOT_OWNER)
        serializer.save()

    def perform_destroy(self, instance):
        owner = instance.participant.user
        if owner is not None and owner != self.request.user:
            raise PermissionDenied(NOT_OWNER)
        instance.delete()


class ConsentViewSet(viewsets.ModelViewSet):
    """Giving and withdrawing consent for a study."""
    queryset = Consent.objects.all()
    serializer_class = ConsentSerializer
    authentication_classes = AUTHENTICATION_CLASSES
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Consent.objects.filter(
            Q(participant__user=self.request.user) | Q(study__researcher=self.request.user)
        )

    def create(self, request, *args, **kwargs):
        """Give consent. Re-giving after a withdrawal reactivates the same record."""
        participant = require_participant(request)
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        study = serializer.validated_data['study']

        existing = Consent.objects.filter(study=study, participant=participant).first()
        if existing:
            if existing.is_active:
                return Response(self.get_serializer(existing).data, status=status.HTTP_200_OK)
            existing.withdrawn_at = None
            existing.save()
            return Response(self.get_serializer(existing).data, status=status.HTTP_200_OK)

        consent = serializer.save(participant=participant)
        return Response(self.get_serializer(consent).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'])
    def withdraw(self, request, pk=None):
        """Withdraw consent. Any application to that study is withdrawn with it."""
        consent = self.get_object()
        if consent.participant.user != request.user:
            raise PermissionDenied("You can only withdraw your own consent.")
        if not consent.is_active:
            return Response(
                {'detail': 'Consent is already withdrawn.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        consent.withdrawn_at = timezone.now()
        consent.save()
        Application.objects.filter(
            study=consent.study,
            participant=consent.participant,
        ).exclude(status='withdrawn').update(status='withdrawn')
        return Response(self.get_serializer(consent).data)

    def perform_destroy(self, instance):
        if instance.participant.user != self.request.user:
            raise PermissionDenied(NOT_OWNER)
        instance.delete()


class ApplicationViewSet(viewsets.ModelViewSet):
    """Participants apply to studies; researchers read applications to their own studies."""
    queryset = Application.objects.all()
    serializer_class = ApplicationSerializer
    authentication_classes = AUTHENTICATION_CLASSES
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return self.queryset.filter(
            study__researcher=self.request.user
        ).select_related('study', 'participant').order_by('application_id')

    def create(self, request, *args, **kwargs):
        linked_participant = participant_of(request)
        data = request.data.copy() if hasattr(request.data, 'copy') else dict(request.data)

        if linked_participant is not None:
            participant = linked_participant
            data['participant'] = linked_participant.pk
        else:
            raw_participant = data.get('participant')
            if raw_participant is None:
                raise ValidationError({'participant': 'This field is required.'})
            participant = get_object_or_404(Participant, pk=raw_participant)

        duplicate_status = (
            status.HTTP_409_CONFLICT
            if linked_participant is not None
            else status.HTTP_400_BAD_REQUEST
        )

        raw_study = data.get('study')
        if raw_study is not None:
            study_obj = Study.objects.filter(pk=raw_study).first()
            if study_obj is not None and Application.objects.filter(
                study=study_obj, participant=participant
            ).exists():
                return Response(
                    {'detail': 'You have already applied to this study.'},
                    status=duplicate_status,
                )

        serializer = self.get_serializer(data=data)
        serializer.is_valid(raise_exception=True)
        study = serializer.validated_data['study']

        if study.status != 'open':
            return Response(
                {'detail': 'This study is not open for applications.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # CONSENT GATE: enforce when a participant applies via their own account.
        if linked_participant is not None:
            consent = Consent.objects.filter(study=study, participant=participant).first()
            if consent is None or not consent.is_active:
                return Response(
                    {'detail': 'You must give consent for this study before applying.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        # DUPLICATE CHECK (409): one application per participant per study.
        if Application.objects.filter(study=study, participant=participant).exists():
            return Response(
                {'detail': 'You have already applied to this study.'},
                status=duplicate_status,
            )

        application = serializer.save(participant=participant)
        return Response(
            self.get_serializer(application).data,
            status=status.HTTP_201_CREATED,
        )

    def perform_update(self, serializer):
        app = serializer.instance
        if app.participant.user != self.request.user and app.study.researcher != self.request.user:
            raise PermissionDenied(NOT_OWNER)
        serializer.save()

    def perform_destroy(self, instance):
        if instance.participant.user != self.request.user:
            raise PermissionDenied("You can only delete your own application.")
        instance.delete()


class AllocationViewSet(viewsets.ModelViewSet):
    """Allocation results. Visible to the study's researcher and the participant."""
    queryset = Allocation.objects.all()
    serializer_class = AllocationSerializer
    authentication_classes = AUTHENTICATION_CLASSES
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return self.queryset.filter(
            study__researcher=self.request.user
        ).select_related(
            'study', 'participant', 'session', 'matching_run'
        ).order_by('allocation_id')

    def perform_create(self, serializer):
        study = serializer.validated_data['study']
        session = serializer.validated_data['session']
        _require_study_owner(study, self.request.user)
        if session.study_id != study.study_id:
            raise ValidationError({'session': 'Session must belong to the allocation study.'})
        serializer.save()

    def perform_update(self, serializer):
        allocation = self.get_object()
        study = serializer.validated_data.get('study', allocation.study)
        session = serializer.validated_data.get('session', allocation.session)
        _require_study_owner(allocation.study, self.request.user)
        _require_study_owner(study, self.request.user)
        if session.study_id != study.study_id:
            raise ValidationError({'session': 'Session must belong to the allocation study.'})
        serializer.save()

    def perform_destroy(self, instance):
        _require_study_owner(instance.study, self.request.user)
        instance.delete()

    def _owned_allocation(self, request, lock=False):
        queryset = self.get_queryset()
        if lock:
            queryset = queryset.select_for_update()
        allocation = get_object_or_404(queryset, pk=self.kwargs['pk'])
        _require_study_owner(allocation.study, request.user)
        return allocation

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def confirm(self, request, pk=None):
        allocation = self._owned_allocation(request, lock=True)
        if allocation.status != 'suggested':
            return Response(
                {'detail': 'Only suggested allocations can be confirmed.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        allocation.status = 'confirmed'
        allocation.decided_at = timezone.now()
        allocation.save(update_fields=['status', 'decided_at'])
        return Response(AllocationSerializer(allocation).data)

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def reject(self, request, pk=None):
        allocation = self._owned_allocation(request, lock=True)
        if allocation.status != 'suggested':
            return Response(
                {'detail': 'Only suggested allocations can be rejected.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        allocation.status = 'rejected'
        allocation.decided_at = timezone.now()
        allocation.save(update_fields=['status', 'decided_at'])
        allocation.study.applications.filter(
            participant=allocation.participant,
            status='selected',
        ).update(status='rejected')
        return Response(AllocationSerializer(allocation).data)

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def withdraw(self, request, pk=None):
        allocation = self._owned_allocation(request, lock=True)
        if allocation.status not in ('suggested', 'confirmed'):
            return Response(
                {'detail': 'Only active allocations can be withdrawn.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        allocation.status = 'withdrawn'
        allocation.decided_at = timezone.now()
        allocation.save(update_fields=['status', 'decided_at'])
        allocation.study.applications.filter(
            participant=allocation.participant
        ).update(status='withdrawn')
        replacement, explanations = recommend_replacement(allocation, request.user)
        allocation.refresh_from_db()
        return Response({
            'withdrawn_allocation': AllocationSerializer(allocation).data,
            'replacement': (
                AllocationSerializer(replacement).data if replacement else None
            ),
            'explanations': explanations,
        })


class RegisterView(APIView):
    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(
            {'message': 'User registered successfully!', 'user_id': user.pk},
            status=status.HTTP_201_CREATED,
        )


class LoginView(APIView):
    def post(self, request):
        username = (request.data.get('username') or '').strip()
        password = request.data.get('password') or ''
        lock_key = f'login_lock:{username.lower()}'
        attempts_key = f'login_attempts:{username.lower()}'

        if username and cache.get(lock_key):
            return Response(
                {'error': 'Account temporarily locked due to too many failed login attempts. Try again later.'},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        user = authenticate(username=username, password=password)
        if user is not None:
            cache.delete(attempts_key)
            cache.delete(lock_key)
            token, _ = Token.objects.get_or_create(user=user)
            return Response({
                'message': 'Login successful!',
                'token': token.key,
                'username': user.username,
                'role': user.role,
                'is_approved': user.is_approved,
            })

        attempts = cache.get(attempts_key, 0) + 1
        if attempts >= MAX_FAILED_ATTEMPTS:
            cache.set(lock_key, True, timeout=LOCKOUT_SECONDS)
            cache.delete(attempts_key)
            return Response(
                {'error': 'Too many failed login attempts. Account locked for 15 minutes.'},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )
        cache.set(attempts_key, attempts, timeout=LOCKOUT_SECONDS)
        return Response(
            {'error': 'Invalid credentials'},
            status=status.HTTP_400_BAD_REQUEST,
        )


class PasswordResetView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        email = (request.data.get('email') or '').strip().lower()
        user = User.objects.filter(email__iexact=email, is_active=True).first()
        if user:
            uid = urlsafe_base64_encode(force_bytes(user.pk))
            token = default_token_generator.make_token(user)
        return Response({
            'message': 'If an account with that email exists, a password reset link has been sent.',
        })


class PasswordResetConfirmView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        uidb64 = request.data.get('uid', '')
        token = request.data.get('token', '')
        new_password = request.data.get('new_password', '')

        try:
            uid = force_str(urlsafe_base64_decode(uidb64))
            user = User.objects.get(pk=uid)
        except (TypeError, ValueError, OverflowError, User.DoesNotExist):
            return Response({'error': 'Invalid reset link.'}, status=status.HTTP_400_BAD_REQUEST)

        if not default_token_generator.check_token(user, token):
            return Response({'error': 'Invalid or expired token.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            validate_password(new_password, user=user)
        except DjangoValidationError as exc:
            return Response({'new_password': list(exc.messages)}, status=status.HTTP_400_BAD_REQUEST)

        user.set_password(new_password)
        user.save()
        Token.objects.filter(user=user).delete()
        return Response({'message': 'Password has been reset successfully.'}, status=status.HTTP_200_OK)


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if hasattr(request.user, 'auth_token'):
            request.user.auth_token.delete()
        logout(request)
        return Response({'message': 'Logged out successfully.'}, status=status.HTTP_200_OK)

