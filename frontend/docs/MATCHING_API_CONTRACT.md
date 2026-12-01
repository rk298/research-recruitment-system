> **Superseded (16 Nov 2026).** This was a proposed contract written before the Django backend
> existed. It does **not** describe the implemented API: routes such as `matching-runs/`,
> `matching-results/`, `matching-reviews/`, `replacement-requests/` and `matching-history/` were
> never built, and there is no replacement-request endpoint (Django recommends a replacement
> automatically when an allocation is withdrawn).
>
> The authoritative contract is `docs/matching-api.md` in the `research-recruitment-system`
> repository, with local setup in `docs/live-react-integration.md`. The frontend follows that
> contract; see the "Django API connection" section of this repository's README. This file is kept
> only as a record of the earlier proposal.

# Matching API contract (Developer 3 handoff)

Status: **proposed integration contract; Django implementation blocked because the
backend repository is not present in this checkout**.

This contract uses snake_case JSON. The current React result adapters accept these
names. All timestamps are ISO 8601 with a timezone and all dates are `YYYY-MM-DD`.

## Authentication and authorization

Every endpoint requires an authenticated researcher who owns the study, or a staff
user with equivalent object permission. Return `401` when authentication is missing
and `403` when the user cannot manage the study. The Django project must supply its
existing DRF authentication classes; do not add a second authentication system in
the matching app. If it uses `SessionAuthentication`, React must send the CSRF token
and cookies. If it uses token/JWT authentication, React must send the existing
`Authorization` header.

## Endpoints

All paths are relative to the configured API base (currently `/api`).

### Run the allocator

`POST /studies/{study_id}/matching-runs/`

Request:

```json
{
  "method": "quota_optimized",
  "reason": "Initial allocation"
}
```

- `method` is `quota_optimized` or `fcfs_comparison`. The normal operation is
  `quota_optimized`; a result also contains the FCFS comparison.
- `reason` is optional, at most 500 characters, and is stored in history.
- The server takes eligibility rules, quotas, sessions, capacities, applications,
  availability, and experience from persisted backend models. Clients must not
  submit or override those inputs here.

Response: `201` with the matching-result representation below. Return `400` for
invalid/incomplete requirements, `404` for an unknown study, and `409` if another
run or requirements edit conflicts with the request.

### Read the current result

`GET /studies/{study_id}/matching-results/`

Response: `200` with the current matching-result representation. Return `404` with
`{"detail": "No matching result exists for this study."}` when no run exists.

Set the frontend configuration to:

```text
VITE_API_MATCHING_RESULTS_PATH=/studies/:id/matching-results/
```

### Review a recommendation

`POST /studies/{study_id}/matching-reviews/`

Request:

```json
{
  "participant_id": 42,
  "decision": "confirmed",
  "reason": "Meets requirements"
}
```

- `decision` is one of `pending`, `confirmed`, `rejected`, or `withdrawn`.
- `reason` is optional for `pending`/`confirmed` and required for `rejected` and
  `withdrawn`.
- The participant must belong to the study's current run. Confirming must enforce
  session capacity transactionally. A withdrawal releases capacity and preserves
  the original recommendation/audit record.

Response: `200`:

```json
{
  "participant_id": 42,
  "decision": "confirmed",
  "reason": "Meets requirements",
  "reviewed_at": "2026-11-16T12:30:00+05:00",
  "reviewed_by": 7
}
```

Return `400` for an invalid transition, `404` when the participant is not in the
current result, and `409` when capacity or a concurrent review prevents the change.

```text
VITE_API_PARTICIPANT_REVIEW_PATH=/studies/:id/matching-reviews/
```

### Request a replacement

`POST /studies/{study_id}/replacement-requests/`

Request:

```json
{
  "participant_id": 42
}
```

The participant must be withdrawn or rejected. The service selects the next
eligible, available, non-allocated reserve participant for the same experience
quota and a session with capacity. It must lock the relevant allocation/capacity
records, never replace an active participant, and never allocate one participant
twice.

Response: `201` when assigned, or `200` when the same request is replayed:

```json
{
  "status": "assigned",
  "withdrawn_participant_id": 42,
  "replacement": {
    "participant_id": 57,
    "group": "intermediate",
    "review_status": "pending"
  }
}
```

When no candidate exists, return `200` with `status: "unfilled"`, `replacement:
null`, and a non-empty `shortfall_reasons` array. Return `409` if the original
allocation is not in a replaceable state.

```text
VITE_API_REPLACEMENT_REQUEST_PATH=/studies/:id/replacement-requests/
```

### Read change history

`GET /studies/{study_id}/matching-history/`

Response: `200`:

```json
{
  "requirements": [
    {
      "version": 3,
      "changed_at": "2026-11-16T09:00:00+05:00",
      "changed_by": 7,
      "reason": "Increased beginner quota",
      "snapshot": {
        "target": 30,
        "quotas": {"beginner": 12, "intermediate": 10, "experienced": 8},
        "sessions": [{"id": 11, "capacity": 15}]
      }
    }
  ],
  "runs": [
    {
      "run_id": 103,
      "run_at": "2026-11-16T09:30:00+05:00",
      "method": "quota_optimized",
      "requirements_version": 3,
      "filled": 26,
      "unfilled": 4,
      "status": "current",
      "reason": "Re-run after requirements change"
    }
  ],
  "reviews": []
}
```

History records are append-only snapshots. Editing a requirement must create a new
requirements version; it must not mutate the inputs or output snapshot of a prior
run.

## Matching-result representation

```json
{
  "run_id": 103,
  "status": "complete",
  "method": "quota_optimized",
  "requirements_version": 3,
  "generated_at": "2026-11-16T09:30:00+05:00",
  "target": 30,
  "filled": 26,
  "unfilled": 4,
  "selected": [
    {
      "id": 42,
      "session_id": 11,
      "experience": "intermediate",
      "review_status": "pending",
      "eligibility_checks": [{"label": "Age 18+", "met": true}],
      "availability_match": true,
      "match_reason": "Eligible and available; assigned to intermediate quota."
    }
  ],
  "positions": [
    {"group": "intermediate", "target": 10, "filled": 9, "unfilled": 1}
  ],
  "sessions": [
    {"id": 11, "capacity": 15, "allocated": 13, "remaining": 2}
  ],
  "shortfall_reasons": [
    {
      "code": "insufficient_eligible_available",
      "group": "experienced",
      "required": 8,
      "available": 5,
      "shortfall": 3,
      "message": "Experienced quota is short by 3: only 5 eligible applicants are available."
    }
  ],
  "withdrawals": [],
  "replacement_candidates": [],
  "comparison": {
    "matching": {"label": "Quota optimized", "filled": 26, "positions": []},
    "fcfs": {"label": "First come, first served", "filled": 24, "positions": []},
    "notes": "FCFS uses eligible applications in application-created order and still enforces availability and capacity."
  },
  "history": []
}
```

The optimizer and FCFS comparison must use the same immutable input snapshot. FCFS
orders by application creation time then primary key for deterministic ties. Both
methods enforce eligibility, availability, one allocation per participant, quota
upper bounds, and session capacity; this makes the comparison meaningful rather
than showing an invalid FCFS allocation.

## Error shape

Use DRF's field-error object for validation and this common shape otherwise:

```json
{
  "detail": "Human-readable explanation.",
  "code": "stable_machine_code"
}
```

## Backend dependencies required before implementation

The Django checkout must identify the existing equivalents of these concepts; the
matching app should reference them rather than introduce duplicates:

| Required capability | Minimum fields/behaviour |
| --- | --- |
| Study ownership | study primary key, owner/research-team permission |
| Requirements | eligibility rules and version/change hook |
| Experience quotas | stable level key and non-negative target per study |
| Sessions | date/time, capacity, study relationship |
| Participant/application | participant, application time, experience level |
| Eligibility answers | evaluable answers or an existing eligibility decision |
| Availability | participant/application-to-session availability |
| Authentication | installed DRF authentication and permission classes |
| Audit convention | actor, timestamp, reason, immutable snapshot strategy |

The backend repository must also provide its Python dependency mechanism so
`ortools` can be pinned consistently. Until these models and conventions are
available, migrations, foreign keys, permissions, serializers, URLs, and reliable
backend tests cannot be implemented safely in this frontend repository.
