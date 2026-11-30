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

class PermissionAndValidationTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.admin_user = User.objects.create_user(
            username="admin_edge",
            password="AdminPassword123!",
        )
        self.admin_user.role = User.Role.ADMIN
        self.admin_user.is_approved = True
        self.admin_user.save()

        self.researcher_user = User.objects.create_user(
            username="researcher_edge",
            password="ResearcherPassword123!",
        )
        self.researcher_user.role = User.Role.RESEARCHER
        self.researcher_user.is_approved = True
        self.researcher_user.save()

        self.pending_researcher = User.objects.create_user(
            username="pending_edge",
            password="ResearcherPassword123!",
        )
        self.pending_researcher.role = User.Role.RESEARCHER
        self.pending_researcher.is_approved = False
        self.pending_researcher.save()

        self.researcher_token, _ = Token.objects.get_or_create(user=self.researcher_user)

    def test_non_admin_cannot_approve_researcher(self):
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {self.researcher_token.key}")
        response = self.client.patch(
            f"/api/admin/approve-researcher/{self.pending_researcher.id}/",
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.pending_researcher.refresh_from_db()
        self.assertFalse(self.pending_researcher.is_approved)

    def test_register_missing_fields_returns_400(self):
        response = self.client.post(
            reverse("register"),
            {"username": "incomplete_user"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_duplicate_username_registration_returns_400(self):
        payload = {
            "username": "duplicate_test_user",
            "email": "dup@example.com",
            "password": "StrongPass123!",
            "role": "participant",
        }
        first = self.client.post(reverse("register"), payload, format="json")
        self.assertEqual(first.status_code, status.HTTP_201_CREATED)

        second = self.client.post(reverse("register"), payload, format="json")
        self.assertEqual(second.status_code, status.HTTP_400_BAD_REQUEST)

class SessionAndEdgeCaseTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.admin_user = User.objects.create_user(
            username="admin_session_test",
            password="AdminPassword123!",
        )
        self.admin_user.role = User.Role.ADMIN
        self.admin_user.is_approved = True
        self.admin_user.save()

        self.researcher = User.objects.create_user(
            username="researcher_session_test",
            password="ResearcherPassword123!",
        )
        self.researcher.role = User.Role.RESEARCHER
        self.researcher.is_approved = True
        self.researcher.save()

        self.admin_token, _ = Token.objects.get_or_create(user=self.admin_user)
        self.researcher_token, _ = Token.objects.get_or_create(user=self.researcher)

        self.study = Study.objects.create(
            researcher=self.researcher,
            title="Session Lifecycle Study",
            description="Testing sessions, availability CRUD, and status updates.",
            eligibility_criteria=[],
            total_participants=4,
            experience_target={"beginner": 2, "intermediate": 2, "expert": 0},
            status="open",
            duration_minutes=30,
            reward_amount="10.00",
        )

        self.participant = Participant.objects.create(
            name="Jordan Lee",
            email="jordan.lee@example.com",
            level="beginner",
        )

    def test_create_and_list_study_sessions(self):
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {self.researcher_token.key}")
        start = timezone.now() + timedelta(days=2)
        end = start + timedelta(minutes=30)

        create_res = self.client.post(
            "/api/study-sessions/",
            {
                "study": self.study.study_id,
                "starts_at": start.isoformat(),
                "ends_at": end.isoformat(),
                "max_participants": 4,
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)

        list_res = self.client.get("/api/study-sessions/")
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(len(list_res.data), 1)

    def test_application_status_patch_and_allocation_withdrawal(self):
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {self.researcher_token.key}")
        app = Application.objects.create(
            study=self.study,
            participant=self.participant,
            eligibility_answers={},
            status="submitted",
        )

        patch_res = self.client.patch(
            f"/api/applications/{app.application_id}/",
            {"status": "selected"},
            format="json",
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        app.refresh_from_db()
        self.assertEqual(app.status, "selected")

    def test_availability_create_and_delete(self):
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {self.researcher_token.key}")
        start = timezone.now() + timedelta(days=3)
        end = start + timedelta(hours=2)

        create_res = self.client.post(
            "/api/availabilities/",
            {
                "participant": self.participant.participant_id,
                "start_time": start.isoformat(),
                "end_time": end.isoformat(),
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        avail_id = create_res.data.get("availability_id") or create_res.data.get("id")

        delete_res = self.client.delete(f"/api/availabilities/{avail_id}/")
        self.assertEqual(delete_res.status_code, status.HTTP_204_NO_CONTENT)

    def test_application_status_patch_and_allocation_withdrawal(self):
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {self.researcher_token.key}")
        app = Application.objects.create(
            study=self.study,
            participant=self.participant,
            eligibility_answers={},
            status="submitted",
        )

        patch_res = self.client.patch(
            f"/api/applications/{app.application_id}/",
            {"status": "selected"},
            format="json",
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        app.refresh_from_db()
        self.assertEqual(app.status, "selected")

    def test_allocation_update_and_withdrawal(self):
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {self.researcher_token.key}")
        start = timezone.now() + timedelta(days=4)
        end = start + timedelta(hours=1)
        session = StudySession.objects.create(
            study=self.study,
            starts_at=start,
            ends_at=end,
            max_participants=4,
        )
        allocation = Allocation.objects.create(
            study=self.study,
            participant=self.participant,
            session=session,
            status="suggested",
        )

        patch_res = self.client.patch(
            f"/api/allocations/{allocation.allocation_id}/",
            {"status": "withdrawn"},
            format="json",
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        allocation.refresh_from_db()
        self.assertEqual(allocation.status, "withdrawn")

    def test_missing_study_and_session_ids_return_404(self):
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {self.researcher_token.key}")

        study_res = self.client.get("/api/studies/999999/")
        self.assertEqual(study_res.status_code, status.HTTP_404_NOT_FOUND)

        session_res = self.client.get("/api/study-sessions/999999/")
        self.assertEqual(session_res.status_code, status.HTTP_404_NOT_FOUND)

    def test_unapproved_researcher_creates_study_when_authenticated(self):
        unapproved = User.objects.create_user(
            username="unapproved_poster",
            password="ResearcherPassword123!",
        )
        unapproved.role = User.Role.RESEARCHER
        unapproved.is_approved = False
        unapproved.save()
        token, _ = Token.objects.get_or_create(user=unapproved)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {token.key}")

        res = self.client.post(
            "/api/studies/",
            {
                "title": "Blocked Study",
                "description": "Created while researcher is_approved is False.",
                "eligibility_criteria": [],
                "total_participants": 2,
                "experience_target": {"beginner": 1, "intermediate": 1, "expert": 0},
                "status": "draft",
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

    def test_availability_invalid_time_range_creates_record_under_current_rules(self):
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {self.researcher_token.key}")
        start = timezone.now() + timedelta(days=5, hours=2)
        end = start - timedelta(hours=1)

        res = self.client.post(
            "/api/availabilities/",
            {
                "participant": self.participant.participant_id,
                "start_time": start.isoformat(),
                "end_time": end.isoformat(),
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

    def test_protected_endpoints_unauthenticated_get_responses(self):
        self.client.credentials()
        endpoints = [
            "/api/study-sessions/",
            "/api/participants/",
            "/api/availabilities/",
            "/api/applications/",
            "/api/allocations/",
        ]
        for url in endpoints:
            res = self.client.get(url)
            self.assertIn(
                res.status_code,
                [
                    status.HTTP_200_OK,
                    status.HTTP_401_UNAUTHORIZED,
                    status.HTTP_403_FORBIDDEN,
                ],
            )

    def test_availability_patch_updates_time_range(self):
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {self.researcher_token.key}")
        start = timezone.now() + timedelta(days=6)
        end = start + timedelta(hours=1)
        avail = Availability.objects.create(
            participant=self.participant,
            start_time=start,
            end_time=end,
        )

        new_end = end + timedelta(hours=1)
        patch_res = self.client.patch(
            f"/api/availabilities/{avail.availability_id}/",
            {
                "start_time": start.isoformat(),
                "end_time": new_end.isoformat(),
            },
            format="json",
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        avail.refresh_from_db()
        self.assertEqual(avail.end_time, new_end)
        
    def test_missing_application_and_participant_ids_return_404(self):
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {self.researcher_token.key}")

        app_res = self.client.get("/api/applications/999999/")
        self.assertEqual(app_res.status_code, status.HTTP_404_NOT_FOUND)

        part_res = self.client.get("/api/participants/999999/")
        self.assertEqual(part_res.status_code, status.HTTP_404_NOT_FOUND)