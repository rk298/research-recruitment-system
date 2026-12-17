from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils import timezone
from rest_framework import serializers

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

LEVELS = [c[0] for c in Participant.LEVEL_CHOICES]
User = get_user_model()


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)

    class Meta:
        model = User
        fields = ('id', 'username', 'email', 'password', 'role')

    def validate_password(self, value):
        try:
            validate_password(value, user=self.instance)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(list(exc.messages))
        return value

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
    class Meta:
        model = Study
        fields = '__all__'
        read_only_fields = ['study_id', 'created_at', 'researcher']

    # VALIDATION: eligibility criteria must be a list of question/answer pairs,
    # otherwise the matching algorithm has nothing consistent to check against.
    def validate_eligibility_criteria(self, value):
        if not isinstance(value, list):
            raise serializers.ValidationError('Must be a list of criteria.')
        for item in value:
            if (
                not isinstance(item, dict)
                or 'question' not in item
                or 'required_answer' not in item
            ):
                raise serializers.ValidationError(
                    'Each criterion needs a "question" and a "required_answer".'
                )
        return value

    def validate_total_participants(self, value):
        if value < 1:
            raise serializers.ValidationError('A study needs at least 1 participant.')
        return value

    # VALIDATION: per-level targets must use valid levels/non-negative ints and
    # sum to total_participants when provided.
    def validate(self, data):
        targets = data.get(
            'experience_target', getattr(self.instance, 'experience_target', None)
        )
        total = data.get(
            'total_participants', getattr(self.instance, 'total_participants', None)
        )
        if targets is not None:
            if not isinstance(targets, dict) or not targets:
                raise serializers.ValidationError({
                    'experience_target': (
                        "Must be a non-empty object like {'beginner': 10, 'expert': 5}."
                    )
                })
            allowed = set(LEVELS) if LEVELS else {'beginner', 'intermediate', 'expert'}
            for level, count in targets.items():
                if level not in allowed:
                    raise serializers.ValidationError({
                        'experience_target': (
                            f"'{level}' is not a valid level. Use one of {sorted(allowed)}."
                        )
                    })
                if isinstance(count, bool) or not isinstance(count, int) or count < 0:
                    raise serializers.ValidationError({
                        'experience_target': (
                            f"Target for '{level}' must be a whole number of 0 or more."
                        )
                    })
            if total is not None and sum(targets.values()) != total:
                raise serializers.ValidationError({
                    'experience_target': (
                        f"Targets add up to {sum(targets.values())} "
                        f"but total_participants is {total}."
                    )
                })
        return data


class StudySessionSerializer(serializers.ModelSerializer):
    class Meta:
        model = StudySession
        fields = '__all__'
        read_only_fields = ['session_id']

    # VALIDATION: a session must end after it starts and must have room for someone.
    def validate(self, data):
        starts = data.get('starts_at', getattr(self.instance, 'starts_at', None))
        ends = data.get('ends_at', getattr(self.instance, 'ends_at', None))
        max_participants = data.get(
            'max_participants', getattr(self.instance, 'max_participants', None)
        )
        if starts and ends and ends <= starts:
            raise serializers.ValidationError({'ends_at': 'Session must end after it starts.'})
        if max_participants is not None and max_participants < 1:
            raise serializers.ValidationError({
                'max_participants': 'A session needs room for at least 1 participant.'
            })
        return data


class ParticipantSerializer(serializers.ModelSerializer):
    class Meta:
        model = Participant
        fields = '__all__'
        read_only_fields = ['participant_id', 'user']

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get('request')
        user = getattr(request, 'user', None)
        is_owner = bool(user and instance.user_id == user.id)
        is_admin = bool(user and (user.is_staff or getattr(user, 'role', None) == 'admin'))
        if not (is_owner or is_admin):
            data.pop('email', None)
            data['name'] = f"Participant {instance.participant_id}"
            data['accessibility_needs'] = 'Provided' if instance.accessibility_needs else 'None'
        return data
    


class AvailabilitySerializer(serializers.ModelSerializer):
    class Meta:
        model = Availability
        fields = '__all__'
        read_only_fields = ['availability_id']

    def validate(self, attrs):
        start = attrs.get('start_time', getattr(self.instance, 'start_time', None))
        end = attrs.get('end_time', getattr(self.instance, 'end_time', None))

        if start and start < timezone.now():
            raise serializers.ValidationError({
                'start_time': 'Start time cannot be in the past.'
            })
        if start and end and end <= start:
            raise serializers.ValidationError({'end_time': 'Must be after start_time.'})

        participant = attrs.get('participant', getattr(self.instance, 'participant', None))
        request = self.context.get('request')
        if request is not None and getattr(request.user, 'participant', None) is not None:
            participant = request.user.participant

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

class ApplicationSerializer(serializers.ModelSerializer):
    participant_name = serializers.SerializerMethodField(read_only=True)
    study_title = serializers.CharField(source='study.title', read_only=True)

    class Meta:
        model = Application
        fields = '__all__'
        read_only_fields = ['application_id', 'applied_at']
        extra_kwargs = {
            'participant': {'required': False},
        }

    def get_participant_name(self, obj):
        request = self.context.get('request')
        user = getattr(request, 'user', None)
        if user and (user.is_staff or getattr(user, 'role', None) == 'admin'):
            return getattr(obj.participant, 'name', None)
        return f"Participant {obj.participant.participant_id}" if obj.participant else None


    def validate_eligibility_answers(self, value):
        if not isinstance(value, dict):
            raise serializers.ValidationError(
                "Must be an object mapping each question to the participant's answer."
            )
        return value


class AllocationSerializer(serializers.ModelSerializer):
    participant_name = serializers.SerializerMethodField(read_only=True)
    participant_level = serializers.CharField(source='participant.level', read_only=True)
    session_starts_at = serializers.DateTimeField(source='session.starts_at', read_only=True)
    session_ends_at = serializers.DateTimeField(source='session.ends_at', read_only=True)

    class Meta:
        model = Allocation
        fields = '__all__'
        read_only_fields = [
            'allocation_id',
            'matching_run',
            'created_at',
            'decided_at',
            'participant_name',
            'participant_level',
            'session_starts_at',
            'session_ends_at',
            'replaces',
        ]

    def get_participant_name(self, obj):
        request = self.context.get('request')
        user = getattr(request, 'user', None)
        if user and (user.is_staff or getattr(user, 'role', None) == 'admin'):
            return getattr(obj.participant, 'name', None)
        return f"Participant {obj.participant.participant_id}" if obj.participant else None


class MatchingRunSerializer(serializers.ModelSerializer):
    allocations = AllocationSerializer(many=True, read_only=True)

    class Meta:
        model = MatchingRun
        fields = '__all__'
        read_only_fields = [
            'run_id',
            'study',
            'created_by',
            'requirement_snapshot',
            'result_summary',
            'explanations',
            'created_at',
            'allocations',
        ]


class RequirementChangeSerializer(serializers.ModelSerializer):
    class Meta:
        model = RequirementChange
        fields = '__all__'
        read_only_fields = ['allocation_id']


class ConsentSerializer(serializers.ModelSerializer):
    study_title = serializers.CharField(source='study.title', read_only=True)
    is_active = serializers.BooleanField(read_only=True)

    class Meta:
        model = Consent
        fields = '__all__'
        read_only_fields = ['consent_id', 'granted_at', 'withdrawn_at', 'participant']


class MatchingRunRequestSerializer(serializers.Serializer):
    algorithm = serializers.ChoiceField(choices=('optimizer', 'fcfs'), default='optimizer')


class RequirementUpdateSerializer(serializers.Serializer):
    eligibility_criteria = serializers.JSONField(required=False)
    total_participants = serializers.IntegerField(required=False, min_value=1)
    experience_target = serializers.JSONField(required=False)
    reason = serializers.CharField(required=False, allow_blank=True, max_length=500)

    def validate(self, attrs):
        requirement_fields = (
            'eligibility_criteria',
            'total_participants',
            'experience_target',
        )
        if not any(key in attrs for key in requirement_fields):
            raise serializers.ValidationError(
                'At least one matching requirement must be supplied.'
            )
        return attrs