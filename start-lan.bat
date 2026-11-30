@echo off
title Army Leave Management System - LAN Server
cd /d "%~dp0"
echo =====================================================================
echo  Army Leave Management System (Internal Administrative Prototype)
echo  Building frontend and starting the LAN server on port 5050...
echo =====================================================================
echo.
if not exist "backend\node_modules" call npm run setup
call npm start
pause
