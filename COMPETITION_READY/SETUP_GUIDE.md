# TRACEFORGE AI — Windows Setup & Startup Guide

## Option 1: One-Click Windows Startup (Recommended)

1. Ensure **Python 3.11+** and **Node.js 18+** are installed on your Windows machine.
2. *(Optional for Gemini AI analysis)* Open **`backend\.env`** and set `GEMINI_API_KEY=<your-key>` (obtained from **Google AI Studio**: https://aistudio.google.com/apikey). If left empty, TRACEFORGE AI automatically runs in **Deterministic Fallback** mode.
3. Double-click **`START_TRACEFORGE.bat`** in the root `TRACEFORGE AI` folder.
3. Wait a few seconds for both terminal windows (FastAPI Backend and Vite Frontend) to finish starting.
4. Open your browser to:
   - **Web Dashboard:** http://127.0.0.1:5173
   - **Swagger API Docs:** http://127.0.0.1:8000/docs

---

## Option 2: Manual Startup (Windows PowerShell)

### Terminal 1 — Backend (FastAPI + SQLite)

```powershell
cd "c:\Users\DELL\Downloads\TRACEFORGE AI"
python -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install --upgrade pip
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt

cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### Terminal 2 — Frontend (React + Vite)

```powershell
cd "c:\Users\DELL\Downloads\TRACEFORGE AI\frontend"
npm install
npm run dev -- --host 127.0.0.1 --port 5173
```

---

## Running Verification Suites

```powershell
# Backend Pytest (9 tests)
cd "c:\Users\DELL\Downloads\TRACEFORGE AI"
backend\.venv\Scripts\python.exe -m pytest backend\tests -v

# Technical Benchmark & Labelled Fixture Validation
backend\.venv\Scripts\python.exe backend\scripts\validate_and_benchmark.py

# Frontend Vitest (5 component tests) + Production TypeScript Build
cd frontend
npm test
npm run build
```
