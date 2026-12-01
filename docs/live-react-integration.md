# Local React integration readiness

## Authentication boundary

The backend has Django users plus DRF session/basic authentication, but no researcher login API. A dedicated login/logout/current-user API remains a Developer 1 dependency. For a local demonstration only, use a staff researcher account and sign in through the Django admin page proxied by Vite.

Matching, result, history, requirement-change, and allocation-decision endpoints require authentication and verify that `request.user` owns the study. Candidate-data endpoints require authentication and return only participants, availability, and applications connected to the current researcher's studies.

Candidate-data APIs are read-only until Developer 1/2 provide participant identity/ownership and a consent model. Enabling anonymous application or availability submission before then would bypass the missing consent boundary.

## Local origin configuration

Defaults in `recruitment_backend/settings.py` allow only these React origins:

- `http://localhost:5173`
- `http://127.0.0.1:5173`

Credentialed CORS is enabled. CSRF protection remains enabled. For other origins, set comma-separated `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS`, and `DJANGO_ALLOWED_HOSTS` environment variables rather than enabling wildcard origins.

The preferred setup is the Vite `/api` and `/admin` proxy. Use the same hostname (`localhost` throughout or `127.0.0.1` throughout), visit `/admin/` first, and complete login so the browser receives both the session and CSRF cookies.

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

Start React, sign in at `http://localhost:5173/admin/`, and then open `/studies/{study_id}/results`.

## Remaining shared dependencies

- Developer 1: researcher login/logout/current-user API and agreed researcher-role authorization.
- Developer 1/2: participant-to-user ownership model if participants authenticate.
- Developer 2: consent record/status and the rule defining which consent state permits matching.
- Developer 2: secure participant registration, availability submission, and study-application endpoints after identity and consent exist.
- Frontend: live Create Study field mapping and session creation remain incomplete; seed data or backend/admin tooling is required for the current demonstration.
- Deployment: production secret key, `DEBUG=False`, HTTPS redirect/HSTS, and secure session/CSRF cookies must be configured outside local HTTP development.
