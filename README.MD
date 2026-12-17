#RESEARCH RECRUITMENT SYSTEM
GitHub Respository: https://github.com/rk298/research-recruitment-system

#Challenge
When manually screening participants based on their personal information in a participant pool, it is difficult to recruit research participants and prone to inadvertent sampling biases. Studies must also include several criteria that must be fulfilled simultaneously (eligibility answers, experience level quotas, session availability etc.) and have to maintain private and auditable participant data.

#Our Route
We developed a matching web platform for participants that was designed to be fair and private, built with a React (Vite) front-end, a Python / Django REST Framework back-end, and Google OR-Tools for deterministic, multi-criteria matching, and SQLite for local prototyping.
- Role based workflow: researchers develop studies and sessions, participants update their profiles/availability and explicitly agree to participate in a study/session, and researcher accounts are approved by admins.
- Privacy & security: Participant names, emails and accessibility notes taken by participants are anonymized from interfaces that researchers are able to access, and only the anonymous shortfall counts and references are viewed by researchers. We also added in password validation, failed login lockout, 24-hour expiring tokens, logout, password reset, and server-side ownership checks.
Matching & replacement: Google OR-Tools matches consented & qualified participants to available sessions to report any unmet quota shortfalls, as well as a first come first served baseline for comparison, and a withdrawal/replacement workflow.
- Core tests: Passed automated Django backend tests (48 passing tests in core/tests.py), manual API/UI tests, security/risk tests.

#The database can be populated with fictional test data using `python manage.py seed_data`.

##Demo Accounts
Participant : Username [participant], password[Raksha.123]
Admin: Username [admin1], password[admin123]
Researcher: Username[Researchertest], password[test.123!]

# 3. How to Run the Web App (Quick Start – Windows)
1. Install Python.
2. Select **Add Python to PATH** during installation.
3. Install Node.js.
4. Download and extract the ZIP file.
5. Double-click `start.bat`.
6. Wait for the website to open. Keep both command windows open.

**If Windows blocks `start.bat`:**
1. Right-click `start.bat`.
2. Select **Properties**.
3. Check that the file is trusted.
4. Select **Unblock**, if available.
5. Click **Apply**, then click **OK**.
6. Run `start.bat` again.

#Running locally
#Backend Django REST framework
```bash
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_data
python manage.py runserver

#Frontend(React/Vite)
cd frontend
npm install
npm run dev

#Automated test 
python manage.py test


