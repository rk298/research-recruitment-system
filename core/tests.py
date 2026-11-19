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
