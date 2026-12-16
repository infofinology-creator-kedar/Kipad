@echo off
rem DM Section: first-time setup + desktop shortcut (Windows). Double-click this file once.
chcp 65001 >nul
setlocal
cd /d "%~dp0"
title DM Section - Desktop shortcut

if not exist "%~dp0launcher.py" (
  echo Yeh file ZIP ke andar se chal rahi hai.
  echo Pehle ZIP par right-click karke "Extract All" karein, jaise C:\DM-Section mein,
  echo phir extract kiye folder ki create-desktop-shortcut.bat chalayein.
  pause
  exit /b 1
)

if exist ".venv\Scripts\python.exe" goto install

rem Find a real Python 3.10+ (the Microsoft Store "python" alias only opens the Store).
set "PY="
py -3 -c "import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)" >nul 2>nul
if not errorlevel 1 set "PY=py -3" & goto havepy
python -c "import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)" >nul 2>nul
if not errorlevel 1 set "PY=python" & goto havepy
echo Python 3.10 ya naya nahi mila.
echo python.org/downloads se Python install karein. Install karte samay
echo "Add python.exe to PATH" par tick lagayein, phir yeh file dobara chalayein.
pause
exit /b 1

:havepy
echo Pehli baar setup ho raha hai, 1-2 minute lagenge...
%PY% -m venv .venv
if errorlevel 1 (
  echo .venv nahi ban paya. Upar ka sandesh dekhein.
  pause
  exit /b 1
)

:install
echo Zaroori packages install ho rahe hain...
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -q -r requirements.txt
if errorlevel 1 (
  echo Zaroori packages install nahi ho paye. Internet check karke dobara chalayein.
  pause
  exit /b 1
)
".venv\Scripts\python.exe" launcher.py --create-shortcut
if errorlevel 1 (
  echo.
  echo Shortcut nahi ban paya. Is folder ki shortcut-log.txt file bhejein.
  echo Tab tak app kholne ke liye start-dm-section.bat par double-click karein.
)
echo.
pause
