
@echo off
cd /d "%~dp0"

python -m pip install -r requirements.txt
python manage.py migrate

start "Backend" cmd /k "python manage.py runserver localhost:8000"

cd frontend
if not exist .env copy .env.example .env

call npm install
call npm run dev -- --host localhost --port 5173 --strictPort --open

pause
