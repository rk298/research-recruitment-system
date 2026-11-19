"""Fake data so the rest of the team has something to work against.

Run with:  python manage.py seed_data
Everyone gets the password "password123". Safe to re-run; it clears its own rows first.
"""
import random
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.utils import timezone

from core.models import (Application, Availability, Consent, Participant, Study,
                         StudySession)

User = get_user_model()

PASSWORD = 'password123'
LEVELS = ['beginner', 'intermediate', 'expert']
FIRST = ['Amira', 'Ben', 'Chloe', 'Daniel', 'Elena', 'Farid', 'Grace', 'Hassan',
         'Imogen', 'Jonas', 'Keira', 'Liam', 'Maya', 'Noah', 'Olivia', 'Pedro',
         'Quinn', 'Rosa', 'Sam', 'Tara', 'Umar', 'Vera', 'Will', 'Xenia']
LAST = ['Ahmed', 'Brown', 'Chen', 'Diaz', 'Evans', 'Fischer', 'Gold', 'Hughes']

NEEDS = ['', '', '', '', 'Wheelchair user, needs step-free access',
         'Prefers written instructions', 'Needs a quiet room', 'Requires a BSL interpreter']


class Command(BaseCommand):
    help = "Create fake researchers, participants, studies, consents and applications."

    def add_arguments(self, parser):
        parser.add_argument('--participants', type=int, default=24,
                            help="How many fake participants to create (default 24).")

    def handle(self, *args, **options):
        random.seed(42)  # same data every run, so the team can compare results
        n = options['participants']

        self.stdout.write("Clearing old seed data…")
        Application.objects.all().delete()
        Consent.objects.all().delete()
        Availability.objects.all().delete()
        StudySession.objects.all().delete()
        Study.objects.all().delete()
        Participant.objects.all().delete()
        User.objects.filter(is_superuser=False).delete()

        # ---- researcher -------------------------------------------------
        researcher = User.objects.create_user(
            username='researcher1', password=PASSWORD,
            first_name='Rita', last_name='Khan', email='researcher1@example.com',
            role='researcher', is_approved=True)

        # ---- participants -----------------------------------------------
        participants = []
        for i in range(n):
            name = f"{random.choice(FIRST)} {random.choice(LAST)}"
            username = f"participant{i + 1}"
            user = User.objects.create_user(
                username=username, password=PASSWORD, email=f"{username}@example.com",
                role='participant', is_approved=True)
            needs = random.choice(NEEDS)
            p = Participant.objects.create(
                user=user,
                name=name,
                email=f"{username}@example.com",
                level=random.choice(LEVELS),
                requires_accessible_venue=bool(needs and 'step-free' in needs),
                accessibility_needs=needs,
            )
            # two availability windows each, over the next fortnight
            for _ in range(2):
                start = timezone.now() + timedelta(days=random.randint(1, 14),
                                                   hours=random.randint(9, 15))
                Availability.objects.create(
                    participant=p, start_time=start, end_time=start + timedelta(hours=3))
            participants.append(p)

        # ---- studies ------------------------------------------------------
        studies = []
        specs = [
            ("Driving simulator study",
             "A one-hour session in a driving simulator, measuring reaction times.",
             [{"question": "Are you over 18?", "required_answer": "yes"},
              {"question": "Do you hold a driving licence?", "required_answer": "yes"}],
             {"beginner": 6, "intermediate": 4, "expert": 2}, 'open'),
            ("Usability test: campus app",
             "Think-aloud usability session on the new student app.",
             [{"question": "Are you a current student?", "required_answer": "yes"}],
             {"beginner": 5, "intermediate": 3, "expert": 2}, 'open'),
            ("Pilot interview study",
             "Short interviews about study habits. Not open yet.",
             [{"question": "Are you over 18?", "required_answer": "yes"}],
             {"beginner": 2, "intermediate": 2, "expert": 1}, 'draft'),
        ]
        for title, desc, criteria, targets, status in specs:
            s = Study.objects.create(
                researcher=researcher, title=title, description=desc,
                eligibility_criteria=criteria,
                total_participants=sum(targets.values()),
                experience_target=targets, status=status)
            for d in (3, 5, 7):
                start = timezone.now() + timedelta(days=d, hours=10)
                StudySession.objects.create(
                    study=s, starts_at=start, ends_at=start + timedelta(hours=2),
                    max_participants=8, is_accessible=(d != 5))
            studies.append(s)

        # ---- consents and applications -------------------------------------
        open_studies = [s for s in studies if s.status == 'open']
        applications = 0
        for p in participants:
            for s in random.sample(open_studies, random.randint(1, len(open_studies))):
                Consent.objects.create(study=s, participant=p)
                answers = {c['question']: ('yes' if random.random() < 0.85 else 'no')
                           for c in s.eligibility_criteria}
                Application.objects.create(
                    study=s, participant=p, eligibility_answers=answers, status='submitted')
                applications += 1

        self.stdout.write(self.style.SUCCESS(
            f"Seeded {len(participants)} participants, {len(studies)} studies, "
            f"{applications} applications."))
        self.stdout.write(f"Researcher login: researcher1 / {PASSWORD}")
        self.stdout.write(f"Participant login: participant1 / {PASSWORD}")
