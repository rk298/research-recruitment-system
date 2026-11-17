from rest_framework import serializers
from django.contrib.auth import get_user_model, authenticate
from django.utils import timezone
from .models import Study, StudySession, Participant, Availability, Application, Allocation

User = get_user_model()

class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)
    
    class Meta:
        model = User
        fields = ('id', 'username', 'email', 'password', 'role')

    def create(self, validated_data):
        role = validated_data.get('role', User.Role.PARTICIPANT)
        is_approved = True if role == User.Role.PARTICIPANT else False

        user = User.objects.create_user(
            username=validated_data['username'],
            email=validated_data.get('email', ''),
            password=validated_data['password'],
            role=role,
            is_approved=is_approved
        )
        return user

class LoginSerializer(serializers.Serializer):
    username = serializers.CharField()
    password = serializers.CharField(write_only=True)

    def validate(self, data):
        user = authenticate(**data)
        if user and user.is_active:
            if user.role == User.Role.RESEARCHER and not user.is_approved:
                raise serializers.ValidationError("Your researcher account is pending approval by an admin.")
            return {'user': user}
        raise serializers.ValidationError("Invalid credentials.")

class StudySerializer(serializers.ModelSerializer):
    class Meta:
        model = Study
        fields = '__all__'
        read_only_fields = ['study_id', 'created_at', 'researcher']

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

    def validate(self, data):
        start = data.get('start_time')
        end = data.get('end_time')
        now = timezone.now()

        #past date check
        if start < now:
            raise serializers.ValidationError({"start_time": "Start time cannot be in the past."})

        #chronological order check
        if end <= now:
            raise serializers.ValidationError({"end_time": "End time cannot be in the past."})

        Participant = data.get('participant')

        #Overlapping availability check
        overlapping = Availability.objects.filter(
            participant=Participant,
            start_time__lt=end,
            end_time__gt=start
        )

        if self.instance:
            overlapping = overlapping.exclude(pk=self.instance.pk)

        if overlapping.exists():
            raise serializers.ValidationError("This availability overlaps with an existing availability.")

        return data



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