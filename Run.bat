@echo off
setlocal
cd /d "%~dp0"
if not exist frontend\dist\index.html (
 echo Run Setup.bat first.
 pause
 exit /b 1
)
call npm run local
if errorlevel 1 pause
