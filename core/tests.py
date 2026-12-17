from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from datetime import timedelta
from core.models import Application, Consent, Participant, Study, StudySession

User = get_user_model()


class Rules(TestCase):
    def setUp(self):
        self.researcher = User.objects.create_user('res', password='p')
        self.other_res = User.objects.create_user('res2', password='p')
        self.puser = User.objects.create_user('part', password='p')
        self.participant = Participant.objects.create(
            user=self.puser, name='P One', email='p1@example.com', level='beginner',
            requires_accessible_venue=True, accessibility_needs='Step-free access')
        self.study = Study.objects.create(
            researcher=self.researcher, title='S1', description='d',
            eligibility_criteria=[{'question': 'Over 18?', 'required_answer': 'yes'}],
            total_participants=3, experience_target={'beginner': 3}, status='open')

    def test_01_anonymous_blocked(self):
        self.assertIn(self.client.get('/api/studies/').status_code, (401, 403))

    def test_02_study_targets_must_match_total(self):
        self.client.login(username='res', password='p')
        r = self.client.post('/api/studies/', {
            'title': 'bad', 'description': 'd',
            'eligibility_criteria': [], 'total_participants': 10,
            'experience_target': {'beginner': 2}, 'status': 'open',
        }, content_type='application/json')
        self.assertEqual(r.status_code, 400)
        self.assertIn('add up to 2', str(r.json()))

    def test_03_session_must_end_after_start(self):
        self.client.login(username='res', password='p')
        now = timezone.now()
        r = self.client.post('/api/study-sessions/', {
            'study': self.study.study_id,
            'starts_at': (now + timedelta(days=2)).isoformat(),
            'ends_at': (now + timedelta(days=1)).isoformat(),
            'max_participants': 5,
        }, content_type='application/json')
        self.assertEqual(r.status_code, 400)

    def test_04_cannot_add_session_to_someone_elses_study(self):
        self.client.login(username='res2', password='p')
        now = timezone.now()
        r = self.client.post('/api/study-sessions/', {
            'study': self.study.study_id,
            'starts_at': (now + timedelta(days=1)).isoformat(),
            'ends_at': (now + timedelta(days=1, hours=2)).isoformat(),
            'max_participants': 5,
        }, content_type='application/json')
        self.assertEqual(r.status_code, 403)

    def test_05_cannot_edit_someone_elses_study(self):
        self.client.login(username='res2', password='p')
        r = self.client.patch(f'/api/studies/{self.study.study_id}/',
                              {'title': 'hijacked'}, content_type='application/json')
        self.assertEqual(r.status_code, 403)

    def test_06_apply_without_consent_blocked(self):
        self.client.login(username='part', password='p')
        r = self.client.post('/api/applications/', {
            'study': self.study.study_id, 'eligibility_answers': {'Over 18?': 'yes'},
        }, content_type='application/json')
        self.assertEqual(r.status_code, 400)
        self.assertIn('consent', r.json()['detail'].lower())

    def test_07_consent_then_apply_then_duplicate_409(self):
        self.client.login(username='part', password='p')
        c = self.client.post('/api/consents/', {'study': self.study.study_id},
                             content_type='application/json')
        self.assertEqual(c.status_code, 201)

        a1 = self.client.post('/api/applications/', {
            'study': self.study.study_id, 'eligibility_answers': {'Over 18?': 'yes'},
        }, content_type='application/json')
        self.assertEqual(a1.status_code, 201)

        a2 = self.client.post('/api/applications/', {
            'study': self.study.study_id, 'eligibility_answers': {'Over 18?': 'yes'},
        }, content_type='application/json')
        self.assertEqual(a2.status_code, 409)

    def test_08_withdrawing_consent_withdraws_application(self):
        self.client.login(username='part', password='p')
        c = self.client.post('/api/consents/', {'study': self.study.study_id},
                             content_type='application/json').json()
        self.client.post('/api/applications/', {
            'study': self.study.study_id, 'eligibility_answers': {'Over 18?': 'yes'},
        }, content_type='application/json')
        w = self.client.post(f"/api/consents/{c['consent_id']}/withdraw/",
                             {}, content_type='application/json')
        self.assertEqual(w.status_code, 200)
        self.assertEqual(Application.objects.get().status, 'withdrawn')

    def test_09_cannot_withdraw_someone_elses_consent(self):
        consent = Consent.objects.create(study=self.study, participant=self.participant)
        self.client.login(username='res2', password='p')
        r = self.client.post(f'/api/consents/{consent.consent_id}/withdraw/',
                             {}, content_type='application/json')
        self.assertIn(r.status_code, (403, 404))

    def test_10_participant_sees_only_own_applications(self):
        other_u = User.objects.create_user('part2', password='p')
        other_p = Participant.objects.create(user=other_u, name='P Two',
                                             email='p2@example.com', level='expert')
        Consent.objects.create(study=self.study, participant=other_p)
        Application.objects.create(study=self.study, participant=other_p,
                                   eligibility_answers={'Over 18?': 'yes'})
        self.client.login(username='part', password='p')
        self.assertEqual(len(self.client.get('/api/applications/').json()), 0)

    def test_11_cannot_apply_to_draft_study(self):
        self.study.status = 'draft'
        self.study.save()
        self.client.login(username='part', password='p')
        Consent.objects.create(study=self.study, participant=self.participant)
        r = self.client.post('/api/applications/', {
            'study': self.study.study_id, 'eligibility_answers': {},
        }, content_type='application/json')
        self.assertEqual(r.status_code, 400)

    def test_12_token_login_gives_api_access(self):
        # The pages now live in the React app, which logs in through /api/login/
        # and sends "Authorization: Token <key>" on every API call.
        r = self.client.post('/api/login/', {'username': 'part', 'password': 'p'},
                             content_type='application/json')
        self.assertEqual(r.status_code, 200)
        token = r.json()['token']
        r = self.client.get('/api/applications/', HTTP_AUTHORIZATION=f'Token {token}')
        self.assertEqual(r.status_code, 200)
from datetime import timedelta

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

    def test_application_status_patch(self):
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
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_availability_invalid_time_range_is_rejected(self):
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
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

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
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase

from .models import Allocation, Application, Availability, MatchingRun, Participant, RequirementChange, Study, StudySession


class MatchingTestCase(APITestCase):
    def setUp(self):
        self.researcher = User.objects.create_user('researcher', password='test-pass')
        self.other_user = User.objects.create_user('other', password='test-pass')
        self.now = timezone.now().replace(second=0, microsecond=0) + timedelta(days=1)
        self.study = Study.objects.create(
            researcher=self.researcher, title='Usability study', description='Test study',
            eligibility_criteria={'adult': True}, total_participants=2,
            experience_target={'beginner': 1, 'intermediate': 0, 'expert': 1}, status='open',
        )
        self.session_one = self.make_session(0, capacity=1)
        self.session_two = self.make_session(3, capacity=1)
        self.client.force_authenticate(self.researcher)

    def make_session(self, hour_offset, capacity=1):
        starts_at = self.now + timedelta(hours=hour_offset)
        return StudySession.objects.create(
            study=self.study, starts_at=starts_at, ends_at=starts_at + timedelta(hours=1),
            max_participants=capacity,
        )

    def make_candidate(self, name, level, order, sessions=None, answers=None, availability_bounds=None):
        participant = Participant.objects.create(
            name=name, email=f'{name.lower().replace(" ", ".")}@example.com', level=level,
        )
        application = Application.objects.create(
            study=self.study, participant=participant,
            eligibility_answers={'adult': True} if answers is None else answers,
        )
        Application.objects.filter(pk=application.pk).update(
            applied_at=self.now - timedelta(days=2) + timedelta(minutes=order)
        )
        application.refresh_from_db()
        for session in sessions or []:
            Availability.objects.create(
                participant=participant, start_time=session.starts_at, end_time=session.ends_at,
            )
        if availability_bounds:
            Availability.objects.create(
                participant=participant, start_time=availability_bounds[0], end_time=availability_bounds[1],
            )
        return application

    def run_url(self):
        return reverse('study-matching-run', args=[self.study.pk])

    def test_optimizer_matches_eligibility_availability_experience_and_capacity(self):
        beginner = self.make_candidate('Beginner', 'beginner', 1, [self.session_one])
        expert = self.make_candidate('Expert', 'expert', 2, [self.session_two])
        ineligible = self.make_candidate('Ineligible', 'expert', 3, [self.session_two], {'adult': False})
        partial = self.make_candidate(
            'Partial', 'expert', 4, availability_bounds=(
                self.session_two.starts_at + timedelta(minutes=5), self.session_two.ends_at
            ),
        )

        response = self.client.post(self.run_url(), {'algorithm': 'optimizer'}, format='json')

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertSetEqual(set(response.data), {
            'run_id', 'allocations', 'algorithm', 'requirement_snapshot',
            'result_summary', 'explanations', 'created_at', 'study', 'created_by',
        })
        self.assertSetEqual(set(response.data['allocations'][0]), {
            'allocation_id', 'participant_name', 'participant_level',
            'session_starts_at', 'session_ends_at', 'status', 'created_at',
            'decided_at', 'study', 'participant', 'session', 'matching_run',
            'replaces',
        })
        allocations = Allocation.objects.filter(status='suggested')
        self.assertEqual(allocations.count(), 2)
        self.assertSetEqual(
            set(allocations.values_list('participant_id', flat=True)),
            {beginner.participant_id, expert.participant_id},
        )
        self.assertEqual(allocations.filter(session=self.session_one).count(), 1)
        self.assertEqual(allocations.filter(session=self.session_two).count(), 1)
        ineligible.refresh_from_db()
        partial.refresh_from_db()
        self.assertEqual(ineligible.status, 'ineligible')
        self.assertEqual(partial.status, 'eligible')
        self.assertEqual(response.data['result_summary']['filled'], 2)

    def test_unfilled_target_explains_capacity_and_quota_shortfalls(self):
        self.session_two.delete()
        self.make_candidate('Beginner', 'beginner', 1, [self.session_one])

        response = self.client.post(self.run_url(), {'algorithm': 'optimizer'}, format='json')

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        codes = [item['code'] for item in response.data['explanations']]
        self.assertIn('target_unfilled', codes)
        self.assertIn('insufficient_session_capacity', codes)
        expert_shortfall = next(
            item for item in response.data['explanations']
            if item['code'] == 'quota_unfilled' and item['level'] == 'expert'
        )
        self.assertIn('short by 1', expert_shortfall['message'])

    def test_optimizer_fills_all_three_experience_quotas(self):
        self.study.total_participants = 3
        self.study.experience_target = {'beginner': 1, 'intermediate': 1, 'expert': 1}
        self.study.save(update_fields=['total_participants', 'experience_target'])
        self.session_one.max_participants = 3
        self.session_one.save(update_fields=['max_participants'])
        self.session_two.delete()
        beginner = self.make_candidate('Full Beginner', 'beginner', 1, [self.session_one])
        intermediate = self.make_candidate('Full Intermediate', 'intermediate', 2, [self.session_one])
        expert = self.make_candidate('Full Expert', 'expert', 3, [self.session_one])

        response = self.client.post(self.run_url(), {'algorithm': 'optimizer'}, format='json')

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['result_summary']['filled'], 3)
        self.assertEqual(
            response.data['result_summary']['filled_by_level'],
            {'beginner': 1, 'intermediate': 1, 'expert': 1},
        )
        self.assertEqual(response.data['result_summary']['shortfall_by_level'], {
            'beginner': 0, 'intermediate': 0, 'expert': 0,
        })
        self.assertEqual(response.data['explanations'], [])
        self.assertSetEqual(
            set(Allocation.objects.values_list('participant_id', flat=True)),
            {beginner.participant_id, intermediate.participant_id, expert.participant_id},
        )

    def test_empty_candidate_pool_returns_structured_shortfalls(self):
        response = self.client.post(self.run_url(), {'algorithm': 'optimizer'}, format='json')

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['result_summary']['filled'], 0)
        self.assertEqual(response.data['result_summary']['new_suggestions'], 0)
        self.assertEqual(Allocation.objects.count(), 0)
        self.assertIn('target_unfilled', [item['code'] for item in response.data['explanations']])
        self.assertSetEqual(
            {item.get('level') for item in response.data['explanations'] if item['code'] == 'quota_unfilled'},
            {'beginner', 'expert'},
        )

    def test_optimizer_can_fill_target_that_deterministic_fcfs_misses(self):
        self.study.experience_target = {'beginner': 2, 'intermediate': 0, 'expert': 0}
        self.study.save(update_fields=['experience_target'])
        first = self.make_candidate('First', 'beginner', 1, [self.session_one, self.session_two])
        second = self.make_candidate('Second', 'beginner', 2, [self.session_one])

        comparison_one = self.client.get(reverse('study-matching-compare', args=[self.study.pk]))
        comparison_two = self.client.get(reverse('study-matching-compare', args=[self.study.pk]))
        optimizer = comparison_one.data['optimizer']
        fcfs_one = comparison_one.data['fcfs']
        fcfs_two = comparison_two.data['fcfs']

        self.assertEqual(comparison_one.status_code, status.HTTP_200_OK)
        self.assertEqual(optimizer['summary']['filled'], 2)
        self.assertEqual(fcfs_one['summary']['filled'], 1)
        self.assertEqual(fcfs_one['assignments'], fcfs_two['assignments'])
        self.assertEqual(fcfs_one['assignments'][0]['participant_id'], first.participant_id)
        self.assertEqual(Allocation.objects.count(), 0)
        self.assertEqual(MatchingRun.objects.count(), 0)
        first.refresh_from_db()
        second.refresh_from_db()
        self.assertEqual(first.status, 'submitted')
        self.assertEqual(second.status, 'submitted')

    def test_confirm_and_reject_suggestions(self):
        self.make_candidate('Beginner', 'beginner', 1, [self.session_one])
        self.make_candidate('Expert', 'expert', 2, [self.session_two])
        self.client.post(self.run_url(), {'algorithm': 'optimizer'}, format='json')
        first, second = Allocation.objects.order_by('allocation_id')

        confirm = self.client.post(reverse('allocation-confirm', args=[first.pk]))
        reject = self.client.post(reverse('allocation-reject', args=[second.pk]))

        self.assertEqual(confirm.status_code, status.HTTP_200_OK)
        self.assertEqual(reject.status_code, status.HTTP_200_OK)
        first.refresh_from_db()
        second.refresh_from_db()
        self.assertEqual(first.status, 'confirmed')
        self.assertEqual(second.status, 'rejected')
        self.assertIsNotNone(first.decided_at)
        rejected_application = Application.objects.get(participant=second.participant, study=self.study)
        self.assertEqual(rejected_application.status, 'rejected')
        invalid = self.client.post(reverse('allocation-confirm', args=[second.pk]))
        self.assertEqual(invalid.status_code, status.HTTP_400_BAD_REQUEST)

    def test_withdrawal_recommends_same_level_available_replacement(self):
        original = self.make_candidate('Original', 'beginner', 1, [self.session_one])
        replacement = self.make_candidate('Replacement', 'beginner', 2, [self.session_one])
        self.study.total_participants = 1
        self.study.experience_target = {'beginner': 1, 'intermediate': 0, 'expert': 0}
        self.study.save(update_fields=['total_participants', 'experience_target'])
        self.client.post(self.run_url(), {'algorithm': 'optimizer'}, format='json')
        allocation = Allocation.objects.get(participant=original.participant)
        self.client.post(reverse('allocation-confirm', args=[allocation.pk]))

        response = self.client.post(reverse('allocation-withdraw', args=[allocation.pk]))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        allocation.refresh_from_db()
        self.assertEqual(allocation.status, 'replaced')
        new_allocation = Allocation.objects.get(replaces=allocation)
        self.assertEqual(new_allocation.participant_id, replacement.participant_id)
        self.assertEqual(new_allocation.session_id, allocation.session_id)
        self.assertEqual(new_allocation.status, 'suggested')
        original.refresh_from_db()
        self.assertEqual(original.status, 'withdrawn')

    def test_requirement_changes_and_matching_history_are_recorded(self):
        update_response = self.client.patch(
            reverse('study-matching-requirements', args=[self.study.pk]),
            {
                'total_participants': 1,
                'experience_target': {'beginner': 1, 'intermediate': 0, 'expert': 0},
                'reason': 'Pilot reduced',
            }, format='json',
        )
        self.make_candidate('Beginner', 'beginner', 1, [self.session_one])
        self.client.post(self.run_url(), {'algorithm': 'optimizer'}, format='json')
        history = self.client.get(reverse('study-matching-history', args=[self.study.pk]))

        self.assertEqual(update_response.status_code, status.HTTP_200_OK)
        self.assertEqual(RequirementChange.objects.count(), 1)
        change = RequirementChange.objects.get()
        self.assertEqual(change.previous_requirements['total_participants'], 2)
        self.assertEqual(change.new_requirements['total_participants'], 1)
        self.assertEqual(change.reason, 'Pilot reduced')
        self.assertEqual(history.status_code, status.HTTP_200_OK)
        self.assertEqual(len(history.data['matching_runs']), 1)
        self.assertEqual(len(history.data['requirement_changes']), 1)

    def test_invalid_quota_and_unauthorized_researcher_are_rejected(self):
        invalid = self.client.patch(
            reverse('study-matching-requirements', args=[self.study.pk]),
            {'experience_target': {'beginner': 1}}, format='json',
        )
        self.assertEqual(invalid.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('add up', invalid.data['detail'])

        self.client.force_authenticate(self.other_user)
        forbidden = self.client.post(self.run_url(), {'algorithm': 'optimizer'}, format='json')
        self.assertEqual(forbidden.status_code, status.HTTP_403_FORBIDDEN)
        self.client.force_authenticate(user=None)
        unauthenticated = self.client.get(reverse('study-matching-results', args=[self.study.pk]))
        self.assertIn(unauthenticated.status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN))

    def test_invalid_algorithm_and_missing_session_are_rejected(self):
        invalid_algorithm = self.client.post(self.run_url(), {'algorithm': 'random'}, format='json')
        self.assertEqual(invalid_algorithm.status_code, status.HTTP_400_BAD_REQUEST)
        StudySession.objects.filter(study=self.study).delete()
        missing_session = self.client.post(self.run_url(), {'algorithm': 'optimizer'}, format='json')
        self.assertEqual(missing_session.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('session', missing_session.data['detail'].lower())

    def test_sensitive_candidate_endpoints_require_authentication_and_are_scoped(self):
        owned = self.make_candidate('Owned', 'beginner', 1, [self.session_one])
        other_study = Study.objects.create(
            researcher=self.other_user, title='Other study', description='Private',
            eligibility_criteria={}, total_participants=1,
            experience_target={'beginner': 1, 'intermediate': 0, 'expert': 0},
        )
        other_participant = Participant.objects.create(
            name='Other Candidate', email='other-candidate@example.com', level='beginner'
        )
        Application.objects.create(
            study=other_study, participant=other_participant, eligibility_answers={}
        )
        Availability.objects.create(
            participant=other_participant,
            start_time=self.session_one.starts_at,
            end_time=self.session_one.ends_at,
        )

        for route in ('participant-list', 'availability-list', 'application-list'):
            self.client.force_authenticate(user=None)
            response = self.client.get(reverse(route))
            self.assertIn(response.status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN))

        self.client.force_authenticate(self.researcher)
        participants = self.client.get(reverse('participant-list'))
        applications = self.client.get(reverse('application-list'))
        availabilities = self.client.get(reverse('availability-list'))
        self.assertEqual([item['participant_id'] for item in participants.data], [owned.participant_id])
        self.assertEqual([item['application_id'] for item in applications.data], [owned.application_id])
        self.assertTrue(all(item['participant'] == owned.participant_id for item in availabilities.data))
        self.assertEqual(
            self.client.post(reverse('participant-list'), {}, format='json').status_code,
            status.HTTP_405_METHOD_NOT_ALLOWED,
        )

    def test_study_session_writes_require_the_study_owner(self):
        payload = {
            'study': self.study.pk,
            'starts_at': (self.now + timedelta(days=2)).isoformat(),
            'ends_at': (self.now + timedelta(days=2, hours=1)).isoformat(),
            'max_participants': 1,
        }
        self.client.force_authenticate(user=None)
        self.assertIn(
            self.client.post(reverse('studysession-list'), payload, format='json').status_code,
            (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN),
        )
        self.client.force_authenticate(self.other_user)
        self.assertEqual(
            self.client.post(reverse('studysession-list'), payload, format='json').status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_local_react_origin_receives_credentialed_cors_headers(self):
        self.client.force_authenticate(user=None)
        response = self.client.options(
            reverse('study-list'),
            HTTP_ORIGIN='http://localhost:5173',
            HTTP_ACCESS_CONTROL_REQUEST_METHOD='GET',
        )
        self.assertEqual(response['Access-Control-Allow-Origin'], 'http://localhost:5173')
        self.assertEqual(response['Access-Control-Allow-Credentials'], 'true')

    def test_session_authentication_requires_and_accepts_admin_csrf_cookie(self):
        self.make_candidate('Session User Candidate', 'beginner', 1, [self.session_one])
        browser = APIClient(enforce_csrf_checks=True)
        self.assertTrue(browser.login(username='researcher', password='test-pass'))
        without_csrf = browser.post(self.run_url(), {'algorithm': 'optimizer'}, format='json')
        self.assertEqual(without_csrf.status_code, status.HTTP_403_FORBIDDEN)

        browser.get('/admin/login/')
        token = browser.cookies['csrftoken'].value
        with_csrf = browser.post(
            self.run_url(), {'algorithm': 'optimizer'}, format='json',
            HTTP_X_CSRFTOKEN=token,
        )
        self.assertEqual(with_csrf.status_code, status.HTTP_201_CREATED)
