@echo off
rem DM Section: first-time setup + desktop shortcut (Windows). Double-click this file once.
chcp 65001 >nul
setlocal
cd /d "%~dp0"
title DM Section - Desktop shortcut

if exist ".venv\Scripts\python.exe" goto install

set "PY="
where py >nul 2>nul && set "PY=py -3"
if not defined PY (where python >nul 2>nul && set "PY=python")
if not defined PY (
  echo Python nahi mila. python.org se Python 3.10 ya naya install karein,
  echo install karte samay "Add python.exe to PATH" par tick lagayein, phir yeh file dobara chalayein.
  pause
  exit /b 1
)
echo Pehli baar setup ho raha hai, 1-2 minute lagenge...
%PY% -m venv .venv
if errorlevel 1 (
  echo .venv nahi ban paya. Upar ka sandesh dekhein.
  pause
  exit /b 1
)

:install
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -q -r requirements.txt
if errorlevel 1 (
  echo Zaroori packages install nahi ho paye. Internet check karke dobara chalayein.
  pause
  exit /b 1
)
".venv\Scripts\python.exe" launcher.py --create-shortcut
echo.
pause
