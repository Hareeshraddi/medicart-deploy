@echo off
setlocal enabledelayedexpansion
title MEDICART Setup

echo ========================================================
echo   MEDICART - Windows Local Setup (No SQL Required)
echo ========================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Node.js is not installed or not on PATH.
    echo Install Node.js 20 LTS or newer from https://nodejs.org/
    pause
    exit /b 1
)

where npm >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] npm is not available on PATH.
    pause
    exit /b 1
)

for /f "tokens=*" %%v in ('node -v') do set NODE_VER=%%v
echo [OK] Node.js detected: %NODE_VER%

echo [1/4] Installing npm dependencies...
call npm install --no-audit --no-fund
if %errorlevel% neq 0 (
    echo [ERROR] Dependency installation failed.
    pause
    exit /b 1
)

echo [2/4] Initializing local directories and secrets...
node scripts/setup.mjs
if %errorlevel% neq 0 (
    echo [ERROR] Directory initialization failed.
    pause
    exit /b 1
)

echo [3/4] Seeding synthetic demo records (preserving existing data)...
node scripts/seed.mjs
if %errorlevel% neq 0 (
    echo [ERROR] Seed step failed.
    pause
    exit /b 1
)

echo [4/4] Setup complete!
echo.
echo   Launch MEDICART using: start.bat
echo   Local URL:             http://localhost:3000
echo   No external database software is required.
echo.
pause
