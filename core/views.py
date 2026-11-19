from django.shortcuts import render
from django.contrib.auth import get_user_model, authenticate
from rest_framework import generics, permissions, status, viewsets
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.authtoken.models import Token
from rest_framework.authentication import TokenAuthentication, SessionAuthentication
from rest_framework.permissions import IsAuthenticated
from .models import Study, StudySession, Participant, Availability, Application, Allocation
from .serializers import StudySerializer, StudySessionSerializer, ParticipantSerializer, AvailabilitySerializer, ApplicationSerializer, AllocationSerializer, RegisterSerializer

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
    queryset = Study.objects.all().order_by('-created_at')
    serializer_class = StudySerializer
    authentication_classes = [TokenAuthentication, SessionAuthentication]
    permission_classes = [IsAuthenticated]

    def perform_create(self, serializer):
        serializer.save(researcher=self.request.user)

class StudySessionViewSet(viewsets.ModelViewSet):
    queryset = StudySession.objects.all()
    serializer_class = StudySessionSerializer

class ParticipantViewSet(viewsets.ModelViewSet):
    queryset = Participant.objects.all()
    serializer_class = ParticipantSerializer

class AvailabilityViewSet(viewsets.ModelViewSet):
    queryset = Availability.objects.all()
    serializer_class = AvailabilitySerializer

class ApplicationViewSet(viewsets.ModelViewSet):
    queryset = Application.objects.all()
    serializer_class = ApplicationSerializer

class AllocationViewSet(viewsets.ModelViewSet):
    queryset = Allocation.objects.all()
    serializer_class = AllocationSerializer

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