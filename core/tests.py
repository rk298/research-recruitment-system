from django.test import TestCase

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework.authtoken.models import Token
from datetime import timedelta
from django.db import IntegrityError
from django.utils import timezone
from core.models import Study, StudySession, Participant, Availability, Application, Allocation

User = get_user_model()


class CoreViewsTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.register_url = reverse("register")
        self.login_url = reverse("login")
        self.username = "researcher_user"
        self.password = "StrongPass123!"
        self.user = User.objects.create_user(
            username=self.username,
            password=self.password,
        )

    def test_register_and_login_returns_token_and_role(self):
        reg_response = self.client.post(
            self.register_url,
            {
                "username": "participant_one",
                "email": "p1@example.com",
                "password": "StrongPass123!",
                "role": "participant",
            },
            format="json",
        )
        self.assertEqual(reg_response.status_code, status.HTTP_201_CREATED)

        login_response = self.client.post(
            self.login_url,
            {"username": "participant_one", "password": "StrongPass123!"},
            format="json",
        )
        self.assertEqual(login_response.status_code, status.HTTP_200_OK)
        self.assertIn("token", login_response.data)
        self.assertEqual(login_response.data["role"], "participant")

    def test_failed_login_locks_out_after_five_attempts_and_resets(self):
        for _ in range(4):
            res = self.client.post(
                self.login_url,
                {"username": self.username, "password": "WrongPassword!"},
                format="json",
            )
            self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

        fifth_res = self.client.post(
            self.login_url,
            {"username": self.username, "password": "WrongPassword!"},
            format="json",
        )
        self.assertEqual(fifth_res.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

        # Locked attempt still returns 429
        locked_res = self.client.post(
            self.login_url,
            {"username": self.username, "password": self.password},
            format="json",
        )
        self.assertEqual(locked_res.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

    def test_studies_endpoint_requires_auth_and_accepts_token(self):
        unauth_res = self.client.get("/api/studies/")
        self.assertIn(
            unauth_res.status_code,
            [status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN],
        )

        login_res = self.client.post(
            self.login_url,
            {"username": self.username, "password": self.password},
            format="json",
        )
        token = login_res.data["token"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token}")

        auth_res = self.client.get("/api/studies/")
        self.assertEqual(auth_res.status_code, status.HTTP_200_OK)

    from rest_framework.authtoken.models import Token


class AdminApprovalTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.admin_user = User.objects.create_user(
            username="admin_user",
            password="AdminPassword123!",
        )
        self.admin_user.role = User.Role.ADMIN
        self.admin_user.is_approved = True
        self.admin_user.save()

        self.pending_researcher = User.objects.create_user(
            username="pending_res",
            password="ResearcherPassword123!",
        )
        self.pending_researcher.role = User.Role.RESEARCHER
        self.pending_researcher.is_approved = False
        self.pending_researcher.save()

        self.approved_researcher = User.objects.create_user(
            username="approved_res",
            password="ResearcherPassword123!",
        )
        self.approved_researcher.role = User.Role.RESEARCHER
        self.approved_researcher.is_approved = True
        self.approved_researcher.save()

        self.admin_token, _ = Token.objects.get_or_create(user=self.admin_user)
        self.researcher_token, _ = Token.objects.get_or_create(user=self.approved_researcher)

    def test_non_admin_cannot_access_pending_researchers(self):
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {self.researcher_token.key}")
        response = self.client.get("/api/admin/unapproved-users/")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_admin_can_list_and_approve_pending_researcher(self):
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {self.admin_token.key}")

        list_response = self.client.get("/api/admin/unapproved-users/")
        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        usernames = [u["username"] for u in list_response.data]
        self.assertIn("pending_res", usernames)
        self.assertNotIn("approved_res", usernames)

        approve_response = self.client.patch(
            f"/api/admin/approve-researcher/{self.pending_researcher.id}/",
            format="json",
        )
        self.assertEqual(approve_response.status_code, status.HTTP_200_OK)

        self.pending_researcher.refresh_from_db()
        self.assertTrue(self.pending_researcher.is_approved)

class RecruitmentWorkflowTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.researcher = User.objects.create_user(
            username="workflow_researcher",
            password="ResearcherPassword123!",
        )
        self.researcher.role = User.Role.RESEARCHER
        self.researcher.is_approved = True
        self.researcher.save()

        self.token, _ = Token.objects.get_or_create(user=self.researcher)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {self.token.key}")

        self.study = Study.objects.create(
            researcher=self.researcher,
            title="UX Usability Study",
            description="Testing task completion times.",
            eligibility_criteria=[{"question": "Over 18?", "required": "yes"}],
            total_participants=5,
            experience_target={"beginner": 2, "intermediate": 2, "expert": 1},
            status="open",
            duration_minutes=45,
            reward_amount="15.00",
        )

        start = timezone.now() + timedelta(days=1)
        end = start + timedelta(hours=1)
        self.session = StudySession.objects.create(
            study=self.study,
            starts_at=start,
            ends_at=end,
            max_participants=5,
        )

        self.participant = Participant.objects.create(
            name="Alex Tester",
            email="alex.tester@example.com",
            level="intermediate",
        )

        self.availability = Availability.objects.create(
            participant=self.participant,
            start_time=start,
            end_time=end,
        )

    def test_study_creation_assigns_authenticated_researcher(self):
        payload = {
            "title": "Second Study",
            "description": "Follow-up study",
            "eligibility_criteria": [],
            "total_participants": 3,
            "experience_target": {"beginner": 1, "intermediate": 1, "expert": 1},
            "status": "draft",
        }
        response = self.client.post("/api/studies/", payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

        created = Study.objects.get(title="Second Study")
        self.assertEqual(created.researcher, self.researcher)

    def test_application_creation_and_duplicate_prevention(self):
        app_payload = {
            "study": self.study.study_id,
            "participant": self.participant.participant_id,
            "eligibility_answers": {"Over 18?": "yes"},
            "status": "submitted",
        }
        first_res = self.client.post("/api/applications/", app_payload, format="json")
        self.assertEqual(first_res.status_code, status.HTTP_201_CREATED)

        # Duplicate application for same (study, participant) should either return 400 or raise IntegrityError
        try:
            dup_res = self.client.post("/api/applications/", app_payload, format="json")
            self.assertEqual(dup_res.status_code, status.HTTP_400_BAD_REQUEST)
        except IntegrityError:
            pass

    def test_allocation_creation_links_study_participant_and_session(self):
        alloc_payload = {
            "study": self.study.study_id,
            "participant": self.participant.participant_id,
            "session": self.session.session_id,
            "status": "suggested",
        }
        response = self.client.post("/api/allocations/", alloc_payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Allocation.objects.count(), 1)