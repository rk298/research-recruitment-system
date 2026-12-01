from datetime import timedelta

from django.contrib.auth.models import User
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
