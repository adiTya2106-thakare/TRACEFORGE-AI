@echo off
setlocal enabledelayedexpansion
title TRACEFORGE AI — Startup Launcher

echo ============================================================================
echo   TRACEFORGE AI - The Black Box Intelligence System for Algo Trading
echo   Techfest IIT Bombay - Delta Exchange Algo Trading Innovation Challenge
echo ============================================================================
echo.

cd /d "%~dp0"

:: 1. Check Python
python --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python is not installed or not on PATH.
    echo Please install Python 3.11+ from https://www.python.org/downloads/
    pause
    exit /b 1
)

:: 2. Check Node.js & npm
node --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js is not installed or not on PATH.
    echo Please install Node.js 18+ from https://nodejs.org/
    pause
    exit /b 1
)

:: 3. Ensure backend venv & dependencies
if not exist "backend\.venv\Scripts\python.exe" (
    echo [SETUP] Creating Python virtual environment in backend\.venv...
    python -m venv backend\.venv
    if errorlevel 1 (
        echo [ERROR] Failed to create Python virtual environment.
        pause
        exit /b 1
    )
)

echo [CHECK] Verifying backend Python dependencies...
backend\.venv\Scripts\python.exe -c "import fastapi, uvicorn, sqlalchemy, reportlab, google.genai, dotenv, websockets, httpx" >nul 2>&1
if errorlevel 1 (
    echo [SETUP] Installing backend dependencies from backend\requirements.txt...
    backend\.venv\Scripts\python.exe -m pip install --upgrade pip
    backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
    if errorlevel 1 (
        echo [ERROR] Failed to install backend dependencies.
        pause
        exit /b 1
    )
)

if not exist "backend\.env" (
    if exist "backend\.env.example" (
        echo [SETUP] Creating backend\.env from backend\.env.example...
        copy /Y "backend\.env.example" "backend\.env" >nul
    )
)

:: 4. Ensure frontend node_modules
if not exist "frontend\node_modules" (
    echo [SETUP] Installing frontend npm dependencies...
    pushd frontend
    call npm install
    if errorlevel 1 (
        popd
        echo [ERROR] Failed to install frontend dependencies.
        pause
        exit /b 1
    )
    popd
)

:: 5. Start Backend & Frontend in dedicated windows
echo [START] Launching FastAPI Backend on http://127.0.0.1:8000 ...
start "TRACEFORGE Backend (FastAPI)" cmd /k "cd /d "%~dp0backend" && .venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000"

timeout /t 3 /nobreak >nul

echo [START] Launching React Frontend on http://127.0.0.1:5173 ...
start "TRACEFORGE Frontend (Vite)" cmd /k "cd /d "%~dp0frontend" && npm run dev -- --host 127.0.0.1 --port 5173"

echo.
echo ============================================================================
echo   TRACEFORGE AI - Forensic Intelligence Studio is starting!
echo.
echo   Product Landing:     http://127.0.0.1:5173/
echo   Intelligence Studio: http://127.0.0.1:5173/app
echo   Live Delta Markets:  http://127.0.0.1:5173/app/markets
echo   Integrations / TV:   http://127.0.0.1:5173/app/integrations
echo   Judge Demo Sequence: http://127.0.0.1:5173/app/demo
echo   Backend API Docs:    http://127.0.0.1:8000/docs
echo   Health Check:        http://127.0.0.1:8000/api/health
echo.
echo   Safety Mode: READ-ONLY DIAGNOSTIC (No live exchange orders)
echo ============================================================================
echo.
pause
