@echo off
setlocal
title MEDICART Launcher

echo ========================================================
echo   Starting MEDICART (Local JSON Persistence)
echo ========================================================

if not exist "node_modules" (
    echo [ERROR] node_modules not found. Please run setup.bat first.
    pause
    exit /b 1
)

REM Check if port 3000 is already occupied without killing unrelated processes
netstat -ano | findstr ":3000 " | findstr "LISTENING" >nul 2>nul
if %errorlevel% equ 0 (
    echo [WARNING] Port 3000 is already in use by another process.
    echo Please close the other application or stop the previous MEDICART instance with stop.bat.
    pause
    exit /b 1
)

node scripts/setup.mjs
echo Launching http://localhost:3000 ...

start "" "http://localhost:3000"
powershell -NoProfile -Command "$p = Start-Process -FilePath 'cmd.exe' -ArgumentList '/c npm run dev' -PassThru -WindowStyle Normal; Set-Content -Path '.medicart.pid' -Value $p.Id; Write-Host ('[OK] MEDICART started (Launcher PID ' + $p.Id + '). Run stop.bat to stop.')"
exit /b 0
