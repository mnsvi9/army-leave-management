@echo off
title Army Leave Management System - LAN Launcher
echo =====================================================================
echo  Army Leave Management System (Internal Administrative Prototype)
echo  Starting Backend (0.0.0.0:5000) and Frontend (0.0.0.0:5173)...
echo =====================================================================
echo.

start "LeaveMgmt-Backend" cmd /k "cd /d "%~dp0backend" && npm start"
start "LeaveMgmt-Frontend" cmd /k "cd /d "%~dp0frontend" && npm run dev"

echo Servers launched in separate windows.
echo Check the Backend window for your LAN IPv4 addresses or run "ipconfig".
pause
