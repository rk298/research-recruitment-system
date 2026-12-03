from collections import Counter

from django.db import transaction
from django.utils import timezone
from ortools.sat.python import cp_model

from .models import Allocation, Application, MatchingRun


ACTIVE_ALLOCATION_STATUSES = ('suggested', 'confirmed')
ELIGIBLE_APPLICATION_STATUSES = ('submitted', 'eligible')
EXPERIENCE_LEVELS = ('beginner', 'intermediate', 'expert')


class MatchingValidationError(ValueError):
    pass


def requirement_snapshot(study):
    return {
        'eligibility_criteria': study.eligibility_criteria,
        'total_participants': study.total_participants,
        'experience_target': study.experience_target,
        'sessions': [
            {
                'session_id': session.session_id,
                'starts_at': session.starts_at.isoformat(),
                'ends_at': session.ends_at.isoformat(),
                'max_participants': session.max_participants,
            }
            for session in study.sessions.order_by('starts_at', 'session_id')
        ],
    }


def validate_study_requirements(study):
    quotas = study.experience_target
    if not isinstance(quotas, dict):
        raise MatchingValidationError('experience_target must be an object keyed by experience level.')

    unknown = sorted(set(quotas) - set(EXPERIENCE_LEVELS))
    if unknown:
        raise MatchingValidationError(f"Unknown experience levels: {', '.join(unknown)}.")

    normalized = {}
    for level in EXPERIENCE_LEVELS:
        value = quotas.get(level, 0)
        if isinstance(value, bool) or not isinstance(value, int) or value < 0:
            raise MatchingValidationError(f"Quota for {level} must be a non-negative integer.")
        normalized[level] = value

    if sum(normalized.values()) != study.total_participants:
        raise MatchingValidationError('Experience quotas must add up to total_participants.')

    sessions = list(study.sessions.order_by('starts_at', 'session_id'))
    if not sessions:
        raise MatchingValidationError('At least one study session is required before matching.')
    for session in sessions:
        if session.ends_at <= session.starts_at:
            raise MatchingValidationError(f'Session {session.session_id} must end after it starts.')
    return normalized, sessions


def _answer_map(answers):
    if isinstance(answers, dict):
        return answers
    if isinstance(answers, list):
        mapped = {}
        for item in answers:
            if isinstance(item, dict):
                key = item.get('id') or item.get('key') or item.get('question')
                if key is not None and 'answer' in item:
                    mapped[str(key)] = item['answer']
        return mapped
    return {}


def _criteria_pairs(criteria):
    if isinstance(criteria, dict):
        return list(criteria.items())
    if not isinstance(criteria, list):
        raise MatchingValidationError('eligibility_criteria must be an object or a list of criteria.')

    pairs = []
    for index, item in enumerate(criteria):
        if not isinstance(item, dict):
            raise MatchingValidationError(f'Eligibility criterion {index + 1} must be an object.')
        key = item.get('id') or item.get('key') or item.get('question')
        if key is None:
            raise MatchingValidationError(f'Eligibility criterion {index + 1} needs an id, key, or question.')
        required_key = next((name for name in ('required_answer', 'required', 'answer') if name in item), None)
        if required_key is None:
            raise MatchingValidationError(f'Eligibility criterion {index + 1} needs a required answer.')
        pairs.append((str(key), item[required_key]))
    return pairs


def is_eligible(criteria, answers):
    provided = _answer_map(answers)
    return all(provided.get(str(key)) == required for key, required in _criteria_pairs(criteria))


def is_available(participant, session):
    return participant.availabilities.filter(
        start_time__lte=session.starts_at,
        end_time__gte=session.ends_at,
    ).exists()


def _matching_context(study, update_application_statuses=False):
    quotas, sessions = validate_study_requirements(study)
    confirmed = list(
        study.allocations.filter(status='confirmed')
        .select_related('participant', 'session')
        .order_by('allocation_id')
    )
    confirmed_by_level = Counter(item.participant.level for item in confirmed)
    if len(confirmed) > study.total_participants:
        raise MatchingValidationError('Confirmed allocations exceed the current participant target.')
    exceeded_levels = [
        level for level in EXPERIENCE_LEVELS
        if confirmed_by_level[level] > quotas[level]
    ]
    if exceeded_levels:
        raise MatchingValidationError(
            f"Confirmed allocations exceed the quota for: {', '.join(exceeded_levels)}."
        )
    remaining_quotas = {
        level: max(0, quotas[level] - confirmed_by_level[level])
        for level in EXPERIENCE_LEVELS
    }
    remaining_total = max(0, study.total_participants - len(confirmed))
    occupied_by_session = Counter(item.session_id for item in confirmed)
    capacities = {
        session.session_id: max(0, session.max_participants - occupied_by_session[session.session_id])
        for session in sessions
    }

    active_participant_ids = set(item.participant_id for item in confirmed)
    applications = list(
        study.applications.filter(status__in=ELIGIBLE_APPLICATION_STATUSES)
        .exclude(participant_id__in=active_participant_ids)
        .select_related('participant')
        .prefetch_related('participant__availabilities')
        .order_by('applied_at', 'application_id')
    )

    eligible = []
    for application in applications:
        passes = is_eligible(study.eligibility_criteria, application.eligibility_answers)
        expected_status = 'eligible' if passes else 'ineligible'
        if update_application_statuses and application.status != expected_status:
            application.status = expected_status
            application.save(update_fields=['status'])
        if passes and remaining_quotas.get(application.participant.level, 0) > 0:
            eligible.append(application)

    edges = {
        (application.application_id, session.session_id)
        for application in eligible
        for session in sessions
        if capacities[session.session_id] > 0 and is_available(application.participant, session)
    }
    return {
        'quotas': quotas,
        'sessions': sessions,
        'confirmed': confirmed,
        'remaining_quotas': remaining_quotas,
        'remaining_total': remaining_total,
        'capacities': capacities,
        'applications': applications,
        'eligible': eligible,
        'edges': edges,
    }


def _optimizer_assignments(context):
    applications = context['eligible']
    sessions = context['sessions']
    model = cp_model.CpModel()
    variables = {
        edge: model.new_bool_var(f'application_{edge[0]}_session_{edge[1]}')
        for edge in sorted(context['edges'])
    }

    for application in applications:
        candidates = [var for (app_id, _), var in variables.items() if app_id == application.application_id]
        if candidates:
            model.add(sum(candidates) <= 1)
    for session in sessions:
        candidates = [var for (_, session_id), var in variables.items() if session_id == session.session_id]
        if candidates:
            model.add(sum(candidates) <= context['capacities'][session.session_id])
    for level in EXPERIENCE_LEVELS:
        ids = {item.application_id for item in applications if item.participant.level == level}
        candidates = [var for (app_id, _), var in variables.items() if app_id in ids]
        if candidates:
            model.add(sum(candidates) <= context['remaining_quotas'][level])
    if variables:
        model.add(sum(variables.values()) <= context['remaining_total'])
        model.maximize(sum(variables.values()))

    solver = cp_model.CpSolver()
    solver.parameters.num_search_workers = 1
    solver.parameters.random_seed = 0
    status = solver.solve(model)
    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return []
    if variables:
        maximum_assignments = int(solver.objective_value)
        model.add(sum(variables.values()) == maximum_assignments)
        ordered_edges = sorted(variables)
        # Once the maximum count is fixed, prefer earlier applications and sessions.
        model.maximize(sum(
            variables[edge] * (len(ordered_edges) - index)
            for index, edge in enumerate(ordered_edges)
        ))
        status = solver.solve(model)
        if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            return []
    return [edge for edge, variable in variables.items() if solver.value(variable)]


def _fcfs_assignments(context):
    remaining_by_level = dict(context['remaining_quotas'])
    remaining_by_session = dict(context['capacities'])
    remaining_total = context['remaining_total']
    assignments = []
    for application in context['eligible']:
        if remaining_total <= 0 or remaining_by_level[application.participant.level] <= 0:
            continue
        for session in context['sessions']:
            edge = (application.application_id, session.session_id)
            if edge in context['edges'] and remaining_by_session[session.session_id] > 0:
                assignments.append(edge)
                remaining_by_level[application.participant.level] -= 1
                remaining_by_session[session.session_id] -= 1
                remaining_total -= 1
                break
    return assignments


def _summary(study, context, assignments, algorithm):
    app_by_id = {item.application_id: item for item in context['eligible']}
    assigned_levels = Counter(app_by_id[app_id].participant.level for app_id, _ in assignments)
    confirmed_levels = Counter(item.participant.level for item in context['confirmed'])
    filled_by_level = {
        level: confirmed_levels[level] + assigned_levels[level]
        for level in EXPERIENCE_LEVELS
    }
    filled = len(context['confirmed']) + len(assignments)
    shortfalls = {
        level: max(0, context['quotas'][level] - filled_by_level[level])
        for level in EXPERIENCE_LEVELS
    }
    explanations = []
    if filled < study.total_participants:
        explanations.append({
            'code': 'target_unfilled',
            'message': f'{study.total_participants - filled} participant place(s) could not be filled.',
        })
    total_capacity = sum(session.max_participants for session in context['sessions'])
    if total_capacity < study.total_participants:
        explanations.append({
            'code': 'insufficient_session_capacity',
            'message': f'Session capacity is {total_capacity}, below the target of {study.total_participants}.',
        })
    for level, amount in shortfalls.items():
        if amount:
            eligible_count = sum(1 for app in context['eligible'] if app.participant.level == level)
            available_count = sum(
                1 for app in context['eligible']
                if app.participant.level == level
                and any((app.application_id, session.session_id) in context['edges'] for session in context['sessions'])
            )
            explanations.append({
                'code': 'quota_unfilled',
                'level': level,
                'message': (
                    f'{level.title()} quota is short by {amount}; '
                    f'{eligible_count} eligible and {available_count} session-compatible candidate(s) were available.'
                ),
            })
    return {
        'algorithm': algorithm,
        'target': study.total_participants,
        'filled': filled,
        'new_suggestions': len(assignments),
        'confirmed_retained': len(context['confirmed']),
        'filled_by_level': filled_by_level,
        'shortfall_by_level': shortfalls,
    }, explanations


def preview_match(study, algorithm, update_application_statuses=False):
    context = _matching_context(study, update_application_statuses)
    assignments = _optimizer_assignments(context) if algorithm == 'optimizer' else _fcfs_assignments(context)
    summary, explanations = _summary(study, context, assignments, algorithm)
    app_by_id = {item.application_id: item for item in context['eligible']}
    session_by_id = {item.session_id: item for item in context['sessions']}
    return {
        'summary': summary,
        'explanations': explanations,
        'assignments': [
            {
                'application_id': app_id,
                'participant_id': app_by_id[app_id].participant_id,
                'participant_name': app_by_id[app_id].participant.name,
                'level': app_by_id[app_id].participant.level,
                'session_id': session_id,
                'session_starts_at': session_by_id[session_id].starts_at,
            }
            for app_id, session_id in assignments
        ],
    }


@transaction.atomic
def run_match(study, user, algorithm='optimizer'):
    if algorithm not in ('optimizer', 'fcfs'):
        raise MatchingValidationError('algorithm must be optimizer or fcfs.')

    study = type(study).objects.select_for_update().get(pk=study.pk)
    previous_suggestions = study.allocations.filter(status='suggested')
    previous_participant_ids = list(previous_suggestions.values_list('participant_id', flat=True))
    previous_suggestions.update(status='rejected', decided_at=timezone.now())
    study.applications.filter(participant_id__in=previous_participant_ids, status='selected').update(status='eligible')

    result = preview_match(study, algorithm, update_application_statuses=True)
    run = MatchingRun.objects.create(
        study=study,
        created_by=user,
        algorithm=algorithm,
        requirement_snapshot=requirement_snapshot(study),
        result_summary=result['summary'],
        explanations=result['explanations'],
    )
    applications = {item.application_id: item for item in study.applications.all()}
    allocations = []
    for assignment in result['assignments']:
        application = applications[assignment['application_id']]
        allocations.append(Allocation(
            study=study,
            participant_id=assignment['participant_id'],
            session_id=assignment['session_id'],
            matching_run=run,
        ))
        application.status = 'selected'
        application.save(update_fields=['status'])
    Allocation.objects.bulk_create(allocations)
    study.status = 'allocated' if result['summary']['filled'] else study.status
    study.save(update_fields=['status'])
    return run


def recommend_replacement(allocation, user):
    study = allocation.study
    active_participant_ids = study.allocations.filter(
        status__in=ACTIVE_ALLOCATION_STATUSES
    ).values_list('participant_id', flat=True)
    candidates = (
        study.applications.filter(status__in=ELIGIBLE_APPLICATION_STATUSES)
        .exclude(participant_id__in=active_participant_ids)
        .select_related('participant')
        .order_by('applied_at', 'application_id')
        .distinct()
    )
    for application in candidates:
        if application.participant.level != allocation.participant.level:
            continue
        if not is_eligible(study.eligibility_criteria, application.eligibility_answers):
            continue
        if not is_available(application.participant, allocation.session):
            continue
        run = MatchingRun.objects.create(
            study=study,
            created_by=user,
            algorithm='replacement',
            requirement_snapshot=requirement_snapshot(study),
            result_summary={'withdrawn_allocation_id': allocation.allocation_id, 'replacement_found': True},
            explanations=[],
        )
        replacement = Allocation.objects.create(
            study=study,
            participant=application.participant,
            session=allocation.session,
            matching_run=run,
            replaces=allocation,
        )
        application.status = 'selected'
        application.save(update_fields=['status'])
        allocation.status = 'replaced'
        allocation.save(update_fields=['status'])
        return replacement, []
    explanation = [{
        'code': 'no_replacement',
        'message': 'No eligible participant at the same experience level is available for this session.',
    }]
    MatchingRun.objects.create(
        study=study,
        created_by=user,
        algorithm='replacement',
        requirement_snapshot=requirement_snapshot(study),
        result_summary={'withdrawn_allocation_id': allocation.allocation_id, 'replacement_found': False},
        explanations=explanation,
    )
    return None, explanation
