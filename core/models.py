from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.db import models
from django.db.models import Q
from django.utils import timezone


class CustomUser(AbstractUser):
    class Role(models.TextChoices):
        RESEARCHER = 'researcher', 'Researcher'
        PARTICIPANT = 'participant', 'Participant'
        ADMIN = 'admin', 'Admin'

    role = models.CharField(max_length=20, choices=Role.choices, default=Role.PARTICIPANT)
    is_approved = models.BooleanField(
        default=False,
        help_text='Required for researchers to be approved by an admin before they can create studies.',
    )

    class Meta:
        swappable = 'AUTH_USER_MODEL'
        verbose_name = 'CustomUser'
        verbose_name_plural = 'CustomUsers'

    def __str__(self):
        return f'{self.username} ({self.role})'


class Study(models.Model):
    STATUS_CHOICES = [
        ('draft', 'Draft'), ('open', 'Open'), ('completed', 'Completed'),
        ('allocated', 'Allocated'), ('closed', 'Closed'),
    ]

    study_id = models.AutoField(primary_key=True)
    researcher = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='studies')
    title = models.CharField(max_length=255)
    description = models.TextField()
    eligibility_criteria = models.JSONField(help_text='List of questions and required answers')
    total_participants = models.PositiveIntegerField(help_text='Total number of participants needed')
    experience_target = models.JSONField(
        help_text='Breakdown of participants needed per level e.g. beginner, intermediate, expert'
    )
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='draft')
    created_at = models.DateTimeField(auto_now_add=True)
    duration_minutes = models.PositiveIntegerField(
        null=True, blank=True, help_text='Estimated study duration in minutes'
    )
    reward_amount = models.DecimalField(
        max_digits=8, decimal_places=2, null=True, blank=True,
        help_text='Participant reward amount',
    )

    def __str__(self):
        return self.title


class StudySession(models.Model):
    session_id = models.AutoField(primary_key=True)
    study = models.ForeignKey(Study, on_delete=models.CASCADE, related_name='sessions')
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    max_participants = models.PositiveIntegerField(help_text='Maximum number of participants for this session')

    def __str__(self):
        return f'{self.study.title} - {self.starts_at}'


class Participant(models.Model):
    LEVEL_CHOICES = [
        ('beginner', 'Beginner'), ('intermediate', 'Intermediate'), ('expert', 'Expert'),
    ]

    participant_id = models.AutoField(primary_key=True)
    name = models.CharField(max_length=255)
    email = models.EmailField(unique=True)
    level = models.CharField(max_length=20, choices=LEVEL_CHOICES)

    def __str__(self):
        return f'{self.name} ({self.level})'


class Availability(models.Model):
    availability_id = models.AutoField(primary_key=True)
    participant = models.ForeignKey(Participant, on_delete=models.CASCADE, related_name='availabilities')
    start_time = models.DateTimeField()
    end_time = models.DateTimeField()

    def __str__(self):
        return f'Slot for {self.participant.name} - {self.start_time} to {self.end_time}'


class Application(models.Model):
    STATUS_CHOICES = [
        ('submitted', 'Submitted'), ('eligible', 'Eligible'), ('ineligible', 'Ineligible'),
        ('selected', 'Selected'), ('rejected', 'Rejected'), ('withdrawn', 'Withdrawn'),
    ]

    application_id = models.AutoField(primary_key=True)
    study = models.ForeignKey(Study, on_delete=models.CASCADE, related_name='applications')
    participant = models.ForeignKey(Participant, on_delete=models.CASCADE, related_name='applications')
    eligibility_answers = models.JSONField(help_text="Participant's answers to the eligibility questions")
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='submitted')
    applied_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('study', 'participant')

    def __str__(self):
        return f'Application {self.application_id} - {self.participant.name} for {self.study.title}'


class Allocation(models.Model):
    STATUS_CHOICES = [
        ('suggested', 'Suggested'), ('confirmed', 'Confirmed'), ('rejected', 'Rejected'),
        ('withdrawn', 'Withdrawn'), ('replaced', 'Replaced'),
    ]

    allocation_id = models.AutoField(primary_key=True)
    study = models.ForeignKey(Study, on_delete=models.CASCADE, related_name='allocations')
    participant = models.ForeignKey(Participant, on_delete=models.CASCADE, related_name='allocations')
    session = models.ForeignKey(StudySession, on_delete=models.CASCADE, related_name='allocations')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='suggested')
    matching_run = models.ForeignKey(
        'MatchingRun', null=True, blank=True, on_delete=models.SET_NULL, related_name='allocations'
    )
    created_at = models.DateTimeField(default=timezone.now, editable=False)
    decided_at = models.DateTimeField(null=True, blank=True)
    replaces = models.ForeignKey(
        'self', null=True, blank=True, on_delete=models.SET_NULL, related_name='replacements'
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=['study', 'participant'],
                condition=Q(status__in=('suggested', 'confirmed')),
                name='unique_active_study_allocation',
            ),
        ]

    def __str__(self):
        return f'Allocation {self.allocation_id} - {self.participant.name} -> Session{self.session_id}'


class MatchingRun(models.Model):
    ALGORITHM_CHOICES = [
        ('optimizer', 'OR-Tools optimizer'), ('fcfs', 'First come, first served'),
        ('replacement', 'Withdrawal replacement'),
    ]

    run_id = models.AutoField(primary_key=True)
    study = models.ForeignKey(Study, on_delete=models.CASCADE, related_name='matching_runs')
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='matching_runs'
    )
    algorithm = models.CharField(max_length=20, choices=ALGORITHM_CHOICES)
    requirement_snapshot = models.JSONField()
    result_summary = models.JSONField(default=dict)
    explanations = models.JSONField(default=list)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at', '-run_id']


class RequirementChange(models.Model):
    change_id = models.AutoField(primary_key=True)
    study = models.ForeignKey(Study, on_delete=models.CASCADE, related_name='requirement_changes')
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='requirement_changes'
    )
    previous_requirements = models.JSONField()
    new_requirements = models.JSONField()
    reason = models.CharField(max_length=500, blank=True)
    changed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-changed_at', '-change_id']
