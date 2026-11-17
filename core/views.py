from django.shortcuts import render
from django.contrib.auth import get_user_model
from rest_framework import generics, permissions, status, viewsets
from rest_framework.response import Response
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