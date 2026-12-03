# Local React integration readiness

## Authentication boundary

The backend has a custom Django user, a React-facing token login at `/api/login/`, and Django session authentication. The merged Axios client uses the token saved by the existing React login screen when present and also sends session/CSRF credentials. A current-user/logout API and finalized role policy remain cross-team dependencies.

Matching, result, history, requirement-change, and allocation-decision endpoints require authentication and verify that `request.user` owns the study. Candidate-data endpoints require authentication and return only participants, availability, and applications connected to the current researcher's studies.

Participant records are read-only. Researcher-scoped application CRUD and the team's legacy availability CRUD are retained, but participant-facing application submission is disabled in the UI until Developer 1/2 provide participant identity/ownership and a consent model. Existing CRUD capability must not be represented as a consent boundary.

## Local origin configuration

Defaults in `recruitment_backend/settings.py` allow only these React origins:

- `http://localhost:5173`
- `http://127.0.0.1:5173`

Credentialed CORS is enabled. CSRF protection remains enabled. For other origins, set comma-separated `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS`, and `DJANGO_ALLOWED_HOSTS` environment variables rather than enabling wildcard origins.

The preferred setup is the Vite `/api` and `/admin` proxy. Use the same hostname (`localhost` throughout or `127.0.0.1` throughout). Either sign in through the React login screen for token authentication or visit `/admin/` first to use Django session/CSRF authentication.

## Empty-database demonstration setup

The checked database currently has no users or domain records. After migration, create a staff researcher:

```powershell
python manage.py createsuperuser --username researcher --email researcher@example.com
```

Do not seed participant applications as a substitute for consent. A full allocation demonstration must wait until Developer 2's consent record/status is available and the matching candidate query can require the agreed valid-consent state. Until then, the browser setup can verify login, CSRF, CORS, ownership errors, and empty results, but it must not be presented as a consent-safe live matching demonstration.

Start Django:

```powershell
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python manage.py migrate
python manage.py runserver localhost:8000
```

Set the React `.env` values:

```dotenv
VITE_USE_MOCK=false
VITE_API_BASE_URL=/api
VITE_DEV_PROXY_TARGET=http://localhost:8000
```

Start React, sign in at `http://localhost:5173/login`, and then open `/studies/{study_id}/results`. An admin session is also supported for local testing.

## Remaining shared dependencies

- Developer 1: logout/current-user API and agreed researcher-role authorization (token login exists).
- Developer 1/2: participant-to-user ownership model if participants authenticate.
- Developer 2: consent record/status and the rule defining which consent state permits matching.
- Developer 2: secure participant registration, availability submission, and study-application endpoints after identity and consent exist.
- Frontend: live Create Study and session field mappings are integrated; consented candidate creation still depends on the participant/consent work above.
- Deployment: production secret key, `DEBUG=False`, HTTPS redirect/HSTS, and secure session/CSRF cookies must be configured outside local HTTP development.
