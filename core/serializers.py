from rest_framework import serializers
from .models import Study, StudySession, Participant, Availability, Application, Allocation

class StudySerializer(serializers.ModelSerializer):
    class Meta:
        model = Study
        fields = '__all__'
        read_only_fields = ['study_id', 'created_at', 'researcher']  # Assuming 'researcher' is set automatically based on the logged-in user

class StudySessionSerializer(serializers.ModelSerializer):
    class Meta:
        model = StudySession
        fields = '__all__'
        read_only_fields = ['session_id']

class ParticipantSerializer(serializers.ModelSerializer):
    class Meta:
        model = Participant
        fields = '__all__'
        read_only_fields = ['participant_id']

class AvailabilitySerializer(serializers.ModelSerializer):
    class Meta:
        model = Availability
        fields = '__all__'
        read_only_fields = ['availability_id']

class ApplicationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Application
        fields = '__all__'
        read_only_fields = ['application_id','applied_at']  # Assuming 'applied_at' is a timestamp field that records when the application was created
        
class AllocationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Allocation
        fields = '__all__'
        read_only_fields = ['allocation_id']