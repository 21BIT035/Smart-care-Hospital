@echo off
setlocal
cd /d "%~dp0"
where node >nul || goto fail
if not exist .venv\Scripts\python.exe (
  py -3.12 -m venv .venv
  if errorlevel 1 goto fail
)
.venv\Scripts\python.exe -m pip install -r ml\requirements.txt || goto fail
call npm ci || goto fail
call npm run setup || goto fail
call npm run build || goto fail
echo Setup complete. Start MongoDB and open Run.bat.
pause
exit /b 0
:fail
echo Setup failed. Check Python 3.12, Node 22.14 or newer and network access.
pause
exit /b 1
