@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0nine\watch.ps1"
if errorlevel 1 pause
