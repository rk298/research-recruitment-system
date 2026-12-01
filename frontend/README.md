# Research Recruitment and Allocation Frontend

This Vite/React app combines the team's authentication, participant availability,
admin approval and dashboard work with Developer 3's study setup, matching, review,
withdrawal/replacement, FCFS comparison and history screens.

## Requirements and scripts

- Node.js 20 or newer
- `npm install`
- `npm run dev` — development server (normally `http://localhost:5173`)
- `npm test` — Vitest suite
- `npm run lint` — ESLint
- `npm run build` — production build

Copy `.env.example` to `.env` before changing the default demo/live settings.

## Routes

The shared shell retains `/login`, `/register`, `/participant-dashboard`,
`/availability`, `/researcher-dashboard`, `/admin-approvals`, password reset routes
and session timeout handling. The allocation workspace adds:

- `/` matching/research dashboard
- `/studies`, `/studies/new`, `/studies/:id`
- `/studies/:id/results` matching and researcher review
- `/applicants`, `/accessibility`, `/settings`
- `/portal-home` the original recruitment portal landing page

## Demo and Django modes

`VITE_USE_MOCK=true` (the default) keeps fictional demo studies in browser
localStorage. It must not be presented as a real matching recommendation.

For Django-backed mode:

```env
VITE_USE_MOCK=false
VITE_API_BASE_URL=/api
VITE_DEV_PROXY_TARGET=http://localhost:8000
```

The proxy forwards `/api`, `/admin` and `/static` to Django. Direct API URLs also
work for origins configured through Django's `CORS_ALLOWED_ORIGINS`,
`CSRF_TRUSTED_ORIGINS` and `DJANGO_ALLOWED_HOSTS` settings.

The API client supports both authentication flows already present in the merged
application: it sends the token saved by the React login screen when available,
and also sends Django session cookies plus the CSRF header for session-authenticated
requests.

## Matching API

All paths are below `VITE_API_BASE_URL`:

| Feature | Endpoint |
| --- | --- |
| Studies | `GET/POST /studies/` |
| Sessions | `GET/POST /study-sessions/` |
| Researcher's applicants | `GET /participants/` |
| Run matching | `POST /studies/{id}/matching/run/` |
| Current results | `GET /studies/{id}/matching/results/` |
| Optimizer/FCFS preview | `GET /studies/{id}/matching/compare/` |
| Matching and requirement history | `GET /studies/{id}/matching/history/` |
| Allocation history | `GET /allocations/` |
| Review actions | `POST /allocations/{id}/confirm/`, `/reject/`, `/withdraw/` |

Create Study maps `total_participants` and the beginner/intermediate/expert quotas
to Django's `experience_target`. Sessions use `starts_at`, `ends_at` and
`max_participants`. Withdrawal asks Django for a same-level, session-compatible
replacement; no separate replacement endpoint exists.

Detailed request/response shapes are in `frontend/docs/MATCHING_API_CONTRACT.md`,
`docs/matching-api.md` and `docs/live-react-integration.md`.

## Known cross-team dependency

There is no participant-to-user consent/ownership model in the current backend.
The merge does not invent one. Participant creation remains unavailable through the
matching workspace, and availability/application ownership cannot be inferred until
that model is supplied by the responsible team. Matching only uses candidate records
that already exist in Django.
