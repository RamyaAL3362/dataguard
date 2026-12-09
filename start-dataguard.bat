@echo off
cd /d "%~dp0"
if not exist node_modules (
  echo Installing DataGuard dependencies. This needs npm registry access.
  call npm install
  if errorlevel 1 (
    echo.
    echo Dependency installation failed. Check your network/npm registry, then rerun this file.
    pause
    exit /b 1
  )
)
echo Starting DataGuard. Keep this window open while using the app.
call npm run dev -- --open
