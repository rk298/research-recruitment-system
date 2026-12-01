# KV6014 Research Participant Allocation System — React Frontend

Initial frontend implementation aligned with the approved Developer 1 / Developer 4 scope, including the subsequently requested **Accessibility** navigation tab.

## Requirements

- Node.js 20+ and npm

## Run locally

```bash
npm install
cp .env.example .env
npm run dev
```

On Windows PowerShell, use `Copy-Item .env.example .env` instead of `cp`.

Visit the local URL shown by Vite (normally http://localhost:5173).

## Pages

- `/` Researcher Dashboard
- `/studies` Studies List
- `/studies/new` Create Study with its first session (localStorage in demo mode; Django in live mode)
- `/studies/:id` Study Details with sessions (live mode can add sessions)
- `/studies/:id/results` Matching Results review: run matching, quota/shortfall summary, confirm/reject/withdraw,
  withdrawals with backend replacement recommendations, FCFS comparison and matching history.
  Components live in `src/components/results/`.
- `/applicants` Applicants
- `/accessibility` Accessibility text size / high contrast preferences
- `/settings` Settings placeholder (not specified yet)

## Demo and live modes

The mode is chosen at build time by `VITE_USE_MOCK`, and the two kinds of data never mix:

| | Demo (`VITE_USE_MOCK=true`, default) | Live (`VITE_USE_MOCK=false`) |
| --- | --- | --- |
| Studies | Fictional seed data in `src/data/mock.js`; new studies saved to this browser's localStorage | Django only, kept in memory; localStorage is not read or written |
| Applicants | Fictional list in `src/data/mock.js` | `GET /participants/` (requires sign-in) |
| Matching | Fixed Django-shaped examples in `src/data/mockMatching.js`; running matching is disabled | Django endpoints below |

Do **not** present demo data as a genuine matching recommendation.

## Django API connection

Contract: `docs/matching-api.md` and `docs/live-react-integration.md` in the `research-recruitment-system` repository. All paths are under `VITE_API_BASE_URL` and end with a slash.

| Feature | Endpoint |
| --- | --- |
| Studies list | `GET /studies/` (public read) |
| Create study | `POST /studies/` (signed in; Django sets `researcher`) |
| Sessions list | `GET /study-sessions/` (public read; grouped by study in the browser) |
| Create session | `POST /study-sessions/` (signed-in study owner) |
| Applicants | `GET /participants/` (signed in; only participants who applied to your studies) |
| Run matching | `POST /studies/{id}/matching/run/` with `{"algorithm": "optimizer" \| "fcfs"}` |
| Current results | `GET /studies/{id}/matching/results/` |
| FCFS comparison (dry run) | `GET /studies/{id}/matching/compare/` |
| History and requirement changes | `GET /studies/{id}/matching/history/` |
| Withdrawn/replaced records | `GET /allocations/` (filtered to the study for display) |
| Confirm / reject / withdraw | `POST /allocations/{id}/confirm/`, `/reject/`, `/withdraw/` |

Replacements are recommended by Django as part of `withdraw`; there is no separate replacement endpoint. Matching, comparison and replacement logic all run on the server. The earlier proposal in `docs/MATCHING_API_CONTRACT.md` is superseded.

### Create Study field mapping (live mode)

| Form field | Django field |
| --- | --- |
| Study title, Description | `title`, `description` |
| Eligibility criteria (one requirement per line) | `eligibility_criteria`: `[{"id": "<slug>", "question": "<line>", "required_answer": true}, …]` |
| Target participants | `total_participants` |
| Beginner / Intermediate / Experienced | `experience_target.beginner` / `.intermediate` / `.expert` |
| Session date + Start time / End time | session `starts_at` / `ends_at` (browser local time sent as UTC ISO 8601) |
| Session capacity | session `max_participants` |

The study is created first, then its session. If the session is refused, the study is kept and Study Details explains the problem and offers the Add session form. Django validation errors are shown next to the matching fields.

### Local setup for live mode

1. Start Django as described in the backend's `docs/live-react-integration.md` (`python manage.py runserver localhost:8000`) and create a staff researcher account with `createsuperuser`.
2. In this project, create `.env`:

   ```
   VITE_USE_MOCK=false
   VITE_API_BASE_URL=/api
   VITE_DEV_PROXY_TARGET=http://localhost:8000
   ```

3. Run `npm run dev`, sign in at `http://localhost:5173/admin/` (proxied to Django), then open `http://localhost:5173/`.

**Recommended: the Vite proxy.** `/api`, `/admin` and `/static` are forwarded to Django, so the browser sees a single origin and the `sessionid` and `csrftoken` cookies work without cross-origin rules. The proxy keeps the original `Host` header so Django's CSRF origin check matches.

**Direct calls** (`VITE_API_BASE_URL=http://localhost:8000/api`) also work. Django enables `corsheaders` with `CORS_ALLOW_CREDENTIALS = True`, and both `CORS_ALLOWED_ORIGINS` and `CSRF_TRUSTED_ORIGINS` default to `http://localhost:5173,http://127.0.0.1:5173`. Use the same hostname for both servers (`localhost` with `localhost`) so the cookies are shared. Other origins must be added through those Django environment variables (and `DJANGO_ALLOWED_HOSTS`), never with wildcards.

The axios client sends cookies (`withCredentials`) and copies the `csrftoken` cookie into the `X-CSRFToken` header on POST requests. No credentials or tokens are stored in the frontend.

Errors are shown on the page: sign-in required (401, or DRF's 403 "credentials were not provided"), not the study owner (403), not found (404), validation messages (400), server errors and network failures.
An actual Django integration must confirm CORS, CSRF/authentication strategy, field names, status vocabulary, pagination and results response shape.

## Current limitations and next steps

- Visual styling is a **provisional original layout**; Cerage's approved designs were not supplied.
- No login screen: the backend has no researcher login/current-user API (Developer 1), so live use needs a Django admin session.
- No consent model yet (Developer 2): participants, availability and applications cannot be created through the API, so live matching has no consented candidates. Do not seed participant records as a substitute.
- The studies list is public and shows every researcher's studies; without a current-user API the frontend cannot filter to "my studies".
- Study status and sessions cannot be edited from the frontend yet (the API supports updates; no UI has been agreed).
- Settings page is a placeholder pending confirmed requirements.
- Accessibility tab is implemented with text-size and contrast controls, form labels, focus indicators and semantic navigation; independent assistive-technology testing remains to be done.
- Live testing against a running Django server with real accounts is still to be done.
- Team GitHub repository and ownership/commit attribution are pending access.

## Git workflow once access is granted

1. Clone the shared repository and inspect existing frontend files.
2. Create a feature branch for the frontend; do not overwrite teammates' work.
3. Merge these `src/` files selectively and reconcile versions/components.
4. Run `npm install`, `npm run build` and review manually before requesting a pull request.

## Build check

```bash
npm run build
```
