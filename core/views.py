from django.shortcuts import render
from rest_framework import viewsets
from .models import Study, StudySession, Participant, Availability, Application, Allocation
from .serializers import StudySerializer, StudySessionSerializer, ParticipantSerializer, AvailabilitySerializer, ApplicationSerializer, AllocationSerializer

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