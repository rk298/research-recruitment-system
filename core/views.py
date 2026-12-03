from django.contrib.auth import authenticate, get_user_model
from django.core.cache import cache
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, permissions, status, viewsets
from rest_framework.authentication import SessionAuthentication, TokenAuthentication
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated, IsAuthenticatedOrReadOnly
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.authtoken.models import Token

from .matching import (
    MatchingValidationError, preview_match, recommend_replacement,
    requirement_snapshot, run_match, validate_study_requirements,
)
from .models import (
    Allocation, Application, Availability, MatchingRun, Participant,
    RequirementChange, Study, StudySession,
)
from .serializers import (
    AllocationSerializer, ApplicationSerializer, AvailabilitySerializer,
    MatchingRunRequestSerializer, MatchingRunSerializer, ParticipantSerializer,
    RegisterSerializer, RequirementChangeSerializer, RequirementUpdateSerializer,
    StudySerializer, StudySessionSerializer,
)


User = get_user_model()
AUTHENTICATION_CLASSES = [TokenAuthentication, SessionAuthentication]
MAX_FAILED_ATTEMPTS = 5
LOCKOUT_SECONDS = 900


def _require_study_owner(study, user):
    if not user.is_authenticated or study.researcher_id != user.id:
        raise PermissionDenied('Only the study researcher can modify or review this study.')


class IsAdminUserRole(permissions.BasePermission):
    def has_permission(self, request, view):
        return bool(
            request.user.is_authenticated
            and request.user.role == User.Role.ADMIN
        )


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
    queryset = Study.objects.all().order_by('-created_at')
    serializer_class = StudySerializer
    authentication_classes = AUTHENTICATION_CLASSES
    permission_classes = [IsAuthenticated]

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
    queryset = StudySession.objects.all().order_by('starts_at', 'session_id')
    serializer_class = StudySessionSerializer
    authentication_classes = AUTHENTICATION_CLASSES
    permission_classes = [IsAuthenticatedOrReadOnly]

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


class ParticipantViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Participant.objects.all()
    serializer_class = ParticipantSerializer
    authentication_classes = AUTHENTICATION_CLASSES
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return self.queryset.filter(
            applications__study__researcher=self.request.user
        ).distinct().order_by('participant_id')


class AvailabilityViewSet(viewsets.ModelViewSet):
    queryset = Availability.objects.all()
    serializer_class = AvailabilitySerializer
    authentication_classes = AUTHENTICATION_CLASSES
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        queryset = self.queryset.order_by('availability_id')
        if self.action == 'list':
            return queryset.filter(
                participant__applications__study__researcher=self.request.user
            ).distinct()
        # Participant ownership/consent is not modelled yet. Keeping detail CRUD
        # preserves the existing availability API without inventing that relation.
        return queryset


class ApplicationViewSet(viewsets.ModelViewSet):
    queryset = Application.objects.all()
    serializer_class = ApplicationSerializer
    authentication_classes = AUTHENTICATION_CLASSES
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return self.queryset.filter(
            study__researcher=self.request.user
        ).select_related('study', 'participant').order_by('application_id')

    def perform_create(self, serializer):
        _require_study_owner(serializer.validated_data['study'], self.request.user)
        serializer.save()

    def perform_update(self, serializer):
        application = self.get_object()
        _require_study_owner(application.study, self.request.user)
        new_study = serializer.validated_data.get('study', application.study)
        _require_study_owner(new_study, self.request.user)
        serializer.save()


class AllocationViewSet(viewsets.ModelViewSet):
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
        username = request.data.get('username')
        email = request.data.get('email', '')
        password = request.data.get('password')
        role = request.data.get('role', User.Role.PARTICIPANT)

        if not username or not password:
            return Response(
                {'error': 'Username and password are required.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if User.objects.filter(username=username).exists():
            return Response(
                {'error': 'Username already exists.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = User.objects.create_user(
            username=username,
            email=email,
            password=password,
            role=role,
            is_approved=role == User.Role.PARTICIPANT,
        )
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
