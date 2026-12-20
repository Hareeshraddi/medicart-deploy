@echo off
setlocal
title MEDICART Backup

echo Creating SHA-256 checksummed local backup...
node scripts/backup.mjs "Manual Windows backup.bat run"
if %errorlevel% neq 0 (
    echo [ERROR] Backup failed.
    pause
    exit /b 1
)
echo [OK] Backup stored under storage\backups\
pause
