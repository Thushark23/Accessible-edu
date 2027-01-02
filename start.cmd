@echo off
cd /d "%~dp0backend"
if not exist .venv\Scripts\python.exe python -m venv .venv
if not exist .venv\Scripts\python.exe goto problem
if not exist .venv\installed-piper-1.9.3 (
 .venv\Scripts\python -m pip install -r requirements.txt || goto problem
 echo ok > .venv\installed-piper-1.9.3
)
.venv\Scripts\python -m app.voices || echo Using backup speech for missing voices. Restart online to retry.
.venv\Scripts\alembic upgrade head || goto problem
echo Open http://127.0.0.1:8739
.venv\Scripts\python serve.py
:problem
pause

