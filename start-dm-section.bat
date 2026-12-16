@echo off
rem Starts DM Section and opens it (same as the desktop shortcut, but keeps this window for error messages).
chcp 65001 >nul
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo Pehle create-desktop-shortcut.bat chalayein.
  pause
  exit /b 1
)
".venv\Scripts\python.exe" launcher.py
if errorlevel 1 pause
