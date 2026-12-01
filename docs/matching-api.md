# Matching API contract

Base path: `/api/`

Matching and allocation-review endpoints require an authenticated Django user who owns the study. The merged API accepts DRF token authentication and Django session authentication. `POST /api/login/` returns a token for the React login flow; session-authenticated unsafe requests still require a CSRF token. The frontend sends the token when present and also supports an admin/session login.

Local credentialed CORS and CSRF origins are restricted to `http://localhost:5173` and `http://127.0.0.1:5173`. Override `CORS_ALLOWED_ORIGINS` and `CSRF_TRUSTED_ORIGINS` with comma-separated origins when a different frontend origin is required. `DJANGO_ALLOWED_HOSTS` similarly controls accepted backend hostnames.

All timestamps are ISO 8601 values. All endpoints use a trailing slash.

## Matching requirement formats

`experience_target` is an object whose supported keys are `beginner`, `intermediate`, and `expert`. Missing levels count as zero, values must be non-negative integers, and their sum must equal `total_participants`.

`eligibility_criteria` accepts either:

```json
{"adult": true, "country": "GB"}
```

or:

```json
[
  {"id": "adult", "question": "Are you 18+?", "required_answer": true},
  {"key": "country", "required": "GB"}
]
```

An application's `eligibility_answers` may be an object with matching keys, or a list containing `{id|key|question, answer}` objects. Values use exact JSON equality. A participant is available only when one availability record fully contains a session's start and end times.

## Run matching

`POST /api/studies/{study_id}/matching/run/`

Request:

```json
{"algorithm": "optimizer"}
```

`algorithm` is `optimizer` (Google OR-Tools) or `fcfs`. The response is `201` with a matching-run record:

```json
{
  "run_id": 12,
  "allocations": [
    {
      "allocation_id": 41,
      "participant_name": "Alex",
      "participant_level": "beginner",
      "session_starts_at": "2026-11-20T10:00:00Z",
      "session_ends_at": "2026-11-20T11:00:00Z",
      "status": "suggested",
      "study": 7,
      "participant": 18,
      "session": 9,
      "matching_run": 12,
      "replaces": null,
      "created_at": "2026-11-16T13:00:00Z",
      "decided_at": null
    }
  ],
  "algorithm": "optimizer",
  "requirement_snapshot": {
    "eligibility_criteria": {"adult": true},
    "total_participants": 3,
    "experience_target": {"beginner": 1, "intermediate": 1, "expert": 1},
    "sessions": [
      {
        "session_id": 9,
        "starts_at": "2026-11-20T10:00:00+00:00",
        "ends_at": "2026-11-20T11:00:00+00:00",
        "max_participants": 2
      }
    ]
  },
  "result_summary": {
    "algorithm": "optimizer",
    "target": 3,
    "filled": 2,
    "new_suggestions": 2,
    "confirmed_retained": 0,
    "filled_by_level": {"beginner": 1, "intermediate": 1, "expert": 0},
    "shortfall_by_level": {"beginner": 0, "intermediate": 0, "expert": 1}
  },
  "explanations": [
    {"code": "target_unfilled", "message": "1 participant place(s) could not be filled."},
    {"code": "quota_unfilled", "level": "expert", "message": "Expert quota is short by 1; 0 eligible and 0 session-compatible candidate(s) were available."}
  ],
  "created_at": "2026-11-16T13:00:00Z",
  "study": 7,
  "created_by": 2
}
```

A new run rejects earlier unconfirmed suggestions, retains confirmed allocations, and allocates only the remaining target/quota/capacity. Invalid requirements return `400 {"detail": "..."}`.

## Results, comparison, and history

- `GET /api/studies/{study_id}/matching/results/` returns `{study_id, latest_run, allocations}`. `allocations` contains the study's current suggested and confirmed allocations.
- `GET /api/studies/{study_id}/matching/compare/` returns `{optimizer, fcfs}`. Each side contains `{summary, explanations, assignments}`. This is a dry run and creates no run or allocation records.
- `GET /api/studies/{study_id}/matching/history/` returns `{matching_runs, requirement_changes}` in newest-first order.

An assignment preview contains `application_id`, `participant_id`, `participant_name`, `level`, `session_id`, and `session_starts_at`.

## Change matching requirements

`PATCH /api/studies/{study_id}/matching/requirements/`

Request one or more requirement fields, with an optional audit reason:

```json
{
  "total_participants": 2,
  "experience_target": {"beginner": 1, "intermediate": 1, "expert": 0},
  "reason": "Reduced pilot size"
}
```

The `200` response is `{study, change}`. `change` includes the complete previous and new requirement/session snapshots, actor, reason, and timestamp. An invalid quota/session configuration returns `400` and is not saved.

## Review suggested allocations

- `POST /api/allocations/{allocation_id}/confirm/` changes a `suggested` allocation to `confirmed` and returns the allocation.
- `POST /api/allocations/{allocation_id}/reject/` changes a `suggested` allocation to `rejected`, rejects its application, and returns the allocation.
- `POST /api/allocations/{allocation_id}/withdraw/` withdraws an active suggestion/confirmation and attempts a same-level, same-session replacement in application order.

Withdrawal response:

```json
{
  "withdrawn_allocation": {},
  "replacement": {},
  "explanations": []
}
```

When a replacement is found, the old allocation status becomes `replaced`, and the replacement is `suggested` with `replaces` pointing to the old allocation. Otherwise the old status remains `withdrawn`, `replacement` is `null`, and `explanations` contains a `no_replacement` item.

Allocation list/detail and the legacy owner-scoped CRUD routes remain available for compatibility:

- `GET /api/allocations/`
- `GET /api/allocations/{allocation_id}/`

They return only allocations belonging to the authenticated researcher's studies. The dedicated confirm/reject/withdraw actions should be used for matching review because they enforce state transitions, timestamps, application status changes and replacement history.

## Candidate-data access

Candidate APIs require authentication. Participant records are read-only and list/detail results are scoped to participants who applied to the current researcher's studies. Application CRUD is scoped to studies owned by the current researcher. Availability list results are similarly scoped, while the legacy availability create/update/delete operations remain available because the existing schema has no participant-to-user ownership relation.

There is still no consent model or participant-to-user link. The matching query does not claim to enforce consent, and participant-facing application submission must remain disabled until those cross-team dependencies define ownership and the valid-consent state. The retained legacy CRUD endpoints are not a substitute for that missing boundary.

Study endpoints require authentication. Study-session reads remain public, while create/update/delete requests require authentication and ownership of the related study.

## Error status codes

- `400`: invalid fields, inconsistent quotas, missing/invalid sessions, or invalid allocation state transition.
- `401` or `403`: authentication is missing (depending on the active DRF authenticator).
- `403`: authenticated user does not own the study.
- `404`: study/allocation is absent or not visible to the authenticated researcher.
