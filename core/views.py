from django.contrib.auth import authenticate, get_user_model
from django.db.models import Q
from django.utils import timezone
from rest_framework import generics, permissions, status, viewsets
from rest_framework.authentication import SessionAuthentication, TokenAuthentication
from rest_framework.authtoken.models import Token
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import (Allocation, Application, Availability, Consent, Participant,
                     Study, StudySession)
from .serializers import (AllocationSerializer, ApplicationSerializer,
                          AvailabilitySerializer, ConsentSerializer,
                          ParticipantSerializer, RegisterSerializer, StudySerializer,
                          StudySessionSerializer)

NOT_OWNER = "You do not own this record."


def participant_of(request):
    """The Participant profile of whoever is logged in, or None."""
    return getattr(request.user, 'participant', None)


def require_participant(request):
    p = participant_of(request)
    if p is None:
        raise ValidationError("Your account has no participant profile.")
    return p


User = get_user_model()

class IsAdminUserRole(permissions.BasePermission):
    """
    Custom permission to only allow users with the 'admin' role to access certain views.
    """
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role == 'admin' and request.user.role == User.Role.ADMIN

class PendingResearchersListview(generics.ListAPIView):
    """
    API view to list all researchers with is_approved=False.
    Only accessible by users with the 'admin' role.
    """
    permission_classes = [IsAdminUserRole]
    serializer_class = RegisterSerializer

    def get_queryset(self):
        return User.objects.filter(role=User.Role.RESEARCHER, is_approved=False)

class ApproveResearcherView(generics.UpdateAPIView):
    """
    API view to approve a researcher by setting is_approved=True.
    Only accessible by users with the 'admin' role.
    """
    permission_classes = [IsAdminUserRole]
    queryset = User.objects.filter(role=User.Role.RESEARCHER)
    lookup_field = 'id'

    def patch(self, request, *args, **kwargs):
        researcher = User.objects.get(id=id, role=User.Role.RESEARCHER)
        researcher.is_approved = True
        researcher.save()
        return Response(
            {"message": f"Researcher {researcher.username} has been approved successfully."}, 
            status=status.HTTP_200_OK
        )
       


class StudyViewSet(viewsets.ModelViewSet):
    """Researchers manage their own studies; everyone can browse open ones."""
    queryset = Study.objects.all().order_by('-created_at')
    serializer_class = StudySerializer
    authentication_classes = [TokenAuthentication, SessionAuthentication]
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = Study.objects.all().order_by('-created_at')
        if self.request.query_params.get('mine') == '1':
            return qs.filter(researcher=self.request.user)
        # browsing: open studies, plus your own whatever their status
        return qs.filter(Q(status='open') | Q(researcher=self.request.user))

    def perform_create(self, serializer):
        serializer.save(researcher=self.request.user)

    # OWNERSHIP (403): only the researcher who created a study may change it.
    def perform_update(self, serializer):
        if serializer.instance.researcher != self.request.user:
            raise PermissionDenied(NOT_OWNER)
        serializer.save()

    def perform_destroy(self, instance):
        if instance.researcher != self.request.user:
            raise PermissionDenied(NOT_OWNER)
        instance.delete()


class StudySessionViewSet(viewsets.ModelViewSet):
    """Sessions belong to a study; only that study's researcher may touch them."""
    queryset = StudySession.objects.all()
    serializer_class = StudySessionSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return StudySession.objects.filter(
            Q(study__status='open') | Q(study__researcher=self.request.user))

    # OWNERSHIP (403): you cannot add a session to someone else's study.
    def perform_create(self, serializer):
        if serializer.validated_data['study'].researcher != self.request.user:
            raise PermissionDenied("You do not own the study you are adding a session to.")
        serializer.save()

    def perform_update(self, serializer):
        if serializer.instance.study.researcher != self.request.user:
            raise PermissionDenied(NOT_OWNER)
        serializer.save()

    def perform_destroy(self, instance):
        if instance.study.researcher != self.request.user:
            raise PermissionDenied(NOT_OWNER)
        instance.delete()


class ParticipantViewSet(viewsets.ModelViewSet):
    """A participant sees and edits only their own profile."""
    queryset = Participant.objects.all()
    serializer_class = ParticipantSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Participant.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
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
    permission_classes = [IsAuthenticated]

    # Accounts linked to a Participant profile only see/change their own slots.
    # Accounts without a linked profile (e.g. registered via /api/register/) keep the
    # original behaviour where the page sends the participant id itself.
    def get_queryset(self):
        if participant_of(self.request) is not None:
            return Availability.objects.filter(participant__user=self.request.user)
        return Availability.objects.all()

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
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Consent.objects.filter(
            Q(participant__user=self.request.user) | Q(study__researcher=self.request.user))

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
            existing.withdrawn_at = None   # consent given again
            existing.save()
            return Response(self.get_serializer(existing).data, status=status.HTTP_200_OK)

        consent = serializer.save(participant=participant)
        return Response(self.get_serializer(consent).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'])
    def withdraw(self, request, pk=None):
        """Withdraw consent. Any application to that study is withdrawn with it."""
        consent = self.get_object()
        # OWNERSHIP (403): only the participant may withdraw their own consent.
        if consent.participant.user != request.user:
            raise PermissionDenied("You can only withdraw your own consent.")
        if not consent.is_active:
            return Response({'detail': 'Consent is already withdrawn.'},
                            status=status.HTTP_400_BAD_REQUEST)
        consent.withdrawn_at = timezone.now()
        consent.save()
        Application.objects.filter(study=consent.study, participant=consent.participant)\
                           .exclude(status='withdrawn').update(status='withdrawn')
        return Response(self.get_serializer(consent).data)

    def perform_destroy(self, instance):
        if instance.participant.user != self.request.user:
            raise PermissionDenied(NOT_OWNER)
        instance.delete()


class ApplicationViewSet(viewsets.ModelViewSet):
    """Participants apply to studies; researchers read applications to their own studies."""
    queryset = Application.objects.all()
    serializer_class = ApplicationSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Application.objects.filter(
            Q(participant__user=self.request.user) | Q(study__researcher=self.request.user))

    def create(self, request, *args, **kwargs):
        participant = require_participant(request)
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        study = serializer.validated_data['study']

        if study.status != 'open':
            return Response({'detail': 'This study is not open for applications.'},
                            status=status.HTTP_400_BAD_REQUEST)

        # CONSENT GATE: no application without active consent for this study.
        consent = Consent.objects.filter(study=study, participant=participant).first()
        if consent is None or not consent.is_active:
            return Response(
                {'detail': 'You must give consent for this study before applying.'},
                status=status.HTTP_400_BAD_REQUEST)

        # DUPLICATE CHECK (409): one application per participant per study.
        if Application.objects.filter(study=study, participant=participant).exists():
            return Response({'detail': 'You have already applied to this study.'},
                            status=status.HTTP_409_CONFLICT)

        application = serializer.save(participant=participant)
        return Response(self.get_serializer(application).data,
                        status=status.HTTP_201_CREATED)

    # OWNERSHIP (403): the applicant may edit their own; the researcher may triage.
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
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Allocation.objects.filter(
            Q(study__researcher=self.request.user) | Q(participant__user=self.request.user))

    def perform_create(self, serializer):
        if serializer.validated_data['study'].researcher != self.request.user:
            raise PermissionDenied("You do not own this study.")
        serializer.save()

    def perform_update(self, serializer):
        if serializer.instance.study.researcher != self.request.user:
            raise PermissionDenied(NOT_OWNER)
        serializer.save()

    def perform_destroy(self, instance):
        if instance.study.researcher != self.request.user:
            raise PermissionDenied(NOT_OWNER)
        instance.delete()


class RegisterView(APIView):
    def post(self, request):
        username = request.data.get('username')
        email = request.data.get('email', '')
        password = request.data.get('password')
        role = request.data.get('role', 'participant')

        if not username or not password:
            return Response({'error': 'Username and password are required.'}, status=status.HTTP_400_BAD_REQUEST)

        if User.objects.filter(username=username).exists():
            return Response({'error': 'Username already exists.'}, status=status.HTTP_400_BAD_REQUEST)

        #Create the user
        user = User.objects.create_user(username=username, email=email, password=password)
        user.role = role
        user.save()

        return Response({'message': 'User registered successfully!'}, status=status.HTTP_201_CREATED)

class LoginView(APIView):
    def post(self, request):
        username = request.data.get('username')
        password = request.data.get('password')

        user = authenticate(username=username, password=password)
        if user is not None:
            token, _= Token.objects.get_or_create(user=user)
            return Response (
                {'message': 'Login successful!',
                 'token' : token.key,
                'username': user.username,
                'role': user.role,
                'is_approved': user.is_approved,
                },
                status=status.HTTP_200_OK,
            )
        return Response(
            {'error': 'Invalid credentials'}, status=status.HTTP_400_BAD_REQUEST
        )
