from django.contrib.auth import authenticate, get_user_model
from django.utils import timezone
from rest_framework import serializers

from .models import (
    Allocation, Application, Availability, MatchingRun, Participant,
    RequirementChange, Study, StudySession,
)


User = get_user_model()


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)

    class Meta:
        model = User
        fields = ('id', 'username', 'email', 'password', 'role')

    def create(self, validated_data):
        role = validated_data.get('role', User.Role.PARTICIPANT)
        return User.objects.create_user(
            username=validated_data['username'],
            email=validated_data.get('email', ''),
            password=validated_data['password'],
            role=role,
            is_approved=role == User.Role.PARTICIPANT,
        )


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField()
    password = serializers.CharField(write_only=True)

    def validate(self, data):
        user = authenticate(**data)
        if user and user.is_active:
            if user.role == User.Role.RESEARCHER and not user.is_approved:
                raise serializers.ValidationError(
                    'Your researcher account is pending approval by an admin.'
                )
            return {'user': user}
        raise serializers.ValidationError('Invalid credentials.')


class StudySerializer(serializers.ModelSerializer):
    def validate(self, attrs):
        total = attrs.get('total_participants', getattr(self.instance, 'total_participants', None))
        quotas = attrs.get('experience_target', getattr(self.instance, 'experience_target', None))
        if quotas is not None:
            if not isinstance(quotas, dict):
                raise serializers.ValidationError({
                    'experience_target': 'Must be an object keyed by experience level.'
                })
            allowed = {'beginner', 'intermediate', 'expert'}
            if set(quotas) - allowed:
                raise serializers.ValidationError({
                    'experience_target': 'Contains an unknown experience level.'
                })
            values = [quotas.get(level, 0) for level in allowed]
            if any(
                isinstance(value, bool) or not isinstance(value, int) or value < 0
                for value in values
            ):
                raise serializers.ValidationError({
                    'experience_target': 'Quota values must be non-negative integers.'
                })
            if total is not None and sum(values) != total:
                raise serializers.ValidationError({
                    'experience_target': 'Quotas must add up to total_participants.'
                })
        return attrs

    class Meta:
        model = Study
        fields = '__all__'
        read_only_fields = ['study_id', 'created_at', 'researcher']


class StudySessionSerializer(serializers.ModelSerializer):
    def validate(self, attrs):
        starts_at = attrs.get('starts_at', getattr(self.instance, 'starts_at', None))
        ends_at = attrs.get('ends_at', getattr(self.instance, 'ends_at', None))
        if starts_at and ends_at and ends_at <= starts_at:
            raise serializers.ValidationError({'ends_at': 'Must be after starts_at.'})
        return attrs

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
    def validate(self, attrs):
        start = attrs.get('start_time', getattr(self.instance, 'start_time', None))
        end = attrs.get('end_time', getattr(self.instance, 'end_time', None))
        participant = attrs.get('participant', getattr(self.instance, 'participant', None))

        if start and start < timezone.now():
            raise serializers.ValidationError({'start_time': 'Start time cannot be in the past.'})
        if start and end and end <= start:
            raise serializers.ValidationError({'end_time': 'Must be after start_time.'})

        if participant and start and end:
            overlapping = Availability.objects.filter(
                participant=participant,
                start_time__lt=end,
                end_time__gt=start,
            )
            if self.instance:
                overlapping = overlapping.exclude(pk=self.instance.pk)
            if overlapping.exists():
                raise serializers.ValidationError(
                    'This availability overlaps with an existing availability.'
                )
        return attrs

    class Meta:
        model = Availability
        fields = '__all__'
        read_only_fields = ['availability_id']


class ApplicationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Application
        fields = '__all__'
        read_only_fields = ['application_id', 'applied_at']


class AllocationSerializer(serializers.ModelSerializer):
    participant_name = serializers.CharField(source='participant.name', read_only=True)
    participant_level = serializers.CharField(source='participant.level', read_only=True)
    session_starts_at = serializers.DateTimeField(source='session.starts_at', read_only=True)
    session_ends_at = serializers.DateTimeField(source='session.ends_at', read_only=True)

    class Meta:
        model = Allocation
        fields = '__all__'
        read_only_fields = [
            'allocation_id', 'matching_run', 'created_at', 'decided_at',
            'participant_name', 'participant_level', 'session_starts_at',
            'session_ends_at', 'replaces',
        ]


class MatchingRunSerializer(serializers.ModelSerializer):
    allocations = AllocationSerializer(many=True, read_only=True)

    class Meta:
        model = MatchingRun
        fields = '__all__'
        read_only_fields = [
            'run_id', 'study', 'created_by', 'requirement_snapshot',
            'result_summary', 'explanations', 'created_at', 'allocations',
        ]


class RequirementChangeSerializer(serializers.ModelSerializer):
    class Meta:
        model = RequirementChange
        fields = '__all__'
        read_only_fields = (
            'change_id', 'study', 'changed_by', 'previous_requirements',
            'new_requirements', 'reason', 'changed_at',
        )


class MatchingRunRequestSerializer(serializers.Serializer):
    algorithm = serializers.ChoiceField(choices=('optimizer', 'fcfs'), default='optimizer')


class RequirementUpdateSerializer(serializers.Serializer):
    eligibility_criteria = serializers.JSONField(required=False)
    total_participants = serializers.IntegerField(required=False, min_value=1)
    experience_target = serializers.JSONField(required=False)
    reason = serializers.CharField(required=False, allow_blank=True, max_length=500)

    def validate(self, attrs):
        requirement_fields = (
            'eligibility_criteria', 'total_participants', 'experience_target'
        )
        if not any(key in attrs for key in requirement_fields):
            raise serializers.ValidationError(
                'At least one matching requirement must be supplied.'
            )
        return attrs
