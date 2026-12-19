@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
 echo Multi-phone mode requires Node.js 20 or newer. For solo mode open index.html.
 pause
 exit /b
)
node server.js
pause
