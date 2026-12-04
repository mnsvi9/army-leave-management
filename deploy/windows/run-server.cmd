@echo off
rem Keeps the Unit Leave Management server running (started by the UnitLeaveManagement scheduled task).
rem Usage: run-server.cmd [path\to\node.exe]   - output goes to logs\server.log
setlocal
set "NODE=%~1"
if "%NODE%"=="" if exist "%ProgramFiles%\nodejs\node.exe" set "NODE=%ProgramFiles%\nodejs\node.exe"
if "%NODE%"=="" set "NODE=node"
cd /d "%~dp0..\..\backend" || exit /b 1
if not exist "..\logs" mkdir "..\logs"
:loop
echo [%date% %time%] starting server>> "..\logs\server.log"
"%NODE%" src\server.js >> "..\logs\server.log" 2>&1
echo [%date% %time%] server stopped (exit %errorlevel%), restarting in 10 s>> "..\logs\server.log"
rem ping instead of timeout: timeout fails when there is no console (scheduled task)
ping -n 11 127.0.0.1 >nul
goto loop
