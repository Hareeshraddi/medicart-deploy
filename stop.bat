@echo off
setlocal
title MEDICART Stop

if not exist ".medicart.pid" (
    echo [INFO] No .medicart.pid file found. Nothing to stop.
    pause
    exit /b 0
)

set /p MPID=<.medicart.pid
echo Stopping MEDICART process tree (PID %MPID%)...
taskkill /PID %MPID% /T /F >nul 2>nul
if %errorlevel% equ 0 (
    echo [OK] MEDICART stopped cleanly.
) else (
    echo [INFO] Process %MPID% was already stopped.
)
del /f /q ".medicart.pid" >nul 2>nul
pause
