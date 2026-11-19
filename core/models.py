from django.db import models
from django.conf import settings

# Custom User model
from django.contrib.auth.models import AbstractUser

class CustomUser(AbstractUser):
    class Role(models.TextChoices):
        RESEARCHER = 'researcher', 'Researcher'
        PARTICIPANT = 'participant', 'Participant'
        ADMIN = 'admin', 'Admin'

    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.PARTICIPANT,
    )

    is_approved = models.BooleanField(
        default=False,
        help_text="Required for researchers to be approved by an admin before they can create studies.")

    class Meta:
        swappable = 'AUTH_USER_MODEL'
        verbose_name = 'CustomUser'
        verbose_name_plural = 'CustomUsers'

    def __str__(self):
        return f"{self.username} ({self.role})"

#STUDY MODEL
#Represent a research study created by a researcher.
class Study(models.Model):
    STATUS_CHOICES = [
        ('draft', 'Draft'),
        ('open', 'Open'),
        ('completed', 'Completed'),
        ('allocated', 'Allocated'),
        ('closed', 'Closed'),
    ]

    study_id = models.AutoField(primary_key=True)
    # Foreign key conecting the study to the researcher (user) who created it
    researcher = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='studies') 
    title = models.CharField(max_length=255)
    description = models.TextField()
    # JSON field to store the eligibility criteria for the study, which can include questions and required answers
    eligibility_criteria = models.JSONField(help_text="List of questions and required answers")
    total_participants = models.PositiveIntegerField(help_text="Total number of participants needed")
    # JSON field to store the breakdown of participants needed per experience level (e.g., beginner, intermediate, expert)
    experience_target = models.JSONField(help_text="Breakdown of participants needed per level e.g. beginner, intermediate, expert")
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='draft')
    created_at = models.DateTimeField(auto_now_add=True)
    duration_minutes = models.PositiveIntegerField(null=True, blank=True, help_text="Estimated study duration in minutes")
    reward_amount = models.DecimalField(max_digits=8, decimal_places=2, null=True, blank=True, help_text="Participant reward amount")

    def __str__(self):
        return self.title

# StudySession model
# Represents a specific session of a study, including its start and end times, and the maximum number of participants allowed.
class StudySession(models.Model):
    session_id = models.AutoField(primary_key=True)
    study = models.ForeignKey(Study, on_delete=models.CASCADE, related_name='sessions')
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    max_participants = models.PositiveIntegerField(help_text="Maximum number of participants for this session")
    # ACCESSIBILITY: matched against Participant.requires_accessible_venue.
    is_accessible = models.BooleanField(default=True, help_text="Venue is step-free / accessible")

    def __str__(self):
        return f"{self.study.title} - {self.starts_at}"

# Participant model
# Store profile data for user sining up as study partcipants.
class Participant(models.Model):
    LEVEL_CHOICES = [
        ('beginner', 'Beginner'),
        ('intermediate', 'Intermediate'),
        ('expert', 'Expert'),
    ]
    participant_id = models.AutoField(primary_key=True)
    # Links the participant profile to a login account, so "my applications" and
    # consent can be tied to whoever is signed in. Null for seeded/demo rows.
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='participant',
                                null=True, blank=True)
    name = models.CharField(max_length=255)
    email = models.EmailField(unique=True)
    level = models.CharField(max_length=20, choices=LEVEL_CHOICES)
    # ACCESSIBILITY: recorded on the profile so researchers can see needs up front.
    requires_accessible_venue = models.BooleanField(default=False)
    accessibility_needs = models.TextField(blank=True, default='',
                                           help_text="Any adjustments the participant needs")

    def __str__(self):
        return f"{self.name} ({self.level})"

# Availability model
# Tracks specific time slots when participants are available for study sessions.
# Each availability entry is linked to a participant and includes start and end times.
class Availability(models.Model):
    availability_id = models.AutoField(primary_key=True)
    participant = models.ForeignKey(Participant, on_delete=models.CASCADE, related_name='availabilities')
    start_time = models.DateTimeField()
    end_time = models.DateTimeField()

    def __str__(self):
        return f"Slot for {self.participant.name} - {self.start_time} to {self.end_time}"

# Application model
# Created when a participant applies to a study session. This forms the candidate pool for the algorithm.
class Application(models.Model):
    STATUS_CHOICES = [
        ('submitted', 'Submitted'),
        ('eligible', 'Eligible'),
        ('ineligible', 'Ineligible'),
        ('selected', 'Selected'),
        ('rejected', 'Rejected'),
        ('withdrawn', 'Withdrawn'),
    ]
    application_id = models.AutoField(primary_key=True)
    study = models.ForeignKey(Study, on_delete=models.CASCADE, related_name='applications')
    participant = models.ForeignKey(Participant, on_delete=models.CASCADE, related_name='applications')
    eligibility_answers = models.JSONField(help_text="Participant's answers to the eligibility questions")
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='submitted')
    applied_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('study', 'participant')  # Ensure a participant can only apply once per study

    def __str__(self):
        return f"Application {self.application_id} - {self.participant.name} for {self.study.title}"

#Allocation model
# The output record generated by the matching engine/algorithm.
# Conects an approved participant to a specific session.

class Allocation(models.Model):
    STATUS_CHOICES = [
        ('suggested', 'Suggested'),
        ('confirmed', 'Confirmed'),
        ('withdrawn', 'Withdrawn'),
        ('replaced', 'Replaced'),
    ]
    allocation_id = models.AutoField(primary_key=True)
    study = models.ForeignKey(Study, on_delete=models.CASCADE, related_name='allocations')
    participant = models.ForeignKey(Participant, on_delete=models.CASCADE, related_name='allocations')
    session = models.ForeignKey(StudySession, on_delete=models.CASCADE, related_name='allocations')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='suggested')

    # REPLACEMENT TRACKING: A self-referential foreign key. If a participant drops out 
    # the new replacement allocation points back to the original allocation ID it replaced.
    replaces = models.ForeignKey('self', null=True, blank=True, on_delete=models.SET_NULL, related_name='replacements')

    def __str__(self):
        return f"Allocation {self.allocation_id} - {self.participant.name} -> Session{self.session_id}"

# Consent model
# A participant must give consent for a study before they are allowed to apply to it.
# Consent can be withdrawn later; we keep the row and stamp withdrawn_at so there is
# an audit trail rather than deleting it.
class Consent(models.Model):
    consent_id = models.AutoField(primary_key=True)
    study = models.ForeignKey(Study, on_delete=models.CASCADE, related_name='consents')
    participant = models.ForeignKey(Participant, on_delete=models.CASCADE, related_name='consents')
    granted_at = models.DateTimeField(auto_now_add=True)
    withdrawn_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        unique_together = ('study', 'participant')  # one consent record per study per participant

    @property
    def is_active(self):
        return self.withdrawn_at is None

    def __str__(self):
        state = 'active' if self.is_active else 'withdrawn'
        return f"Consent {self.participant.name} -> {self.study.title} ({state})"
