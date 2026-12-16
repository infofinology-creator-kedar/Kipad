@echo off
rem Fetch the newest DM Section from GitHub now, then open the app. Kept on one line so the
rem update can safely replace this file while it runs.
cd /d "%~dp0" & chcp 65001 >nul & ".venv\Scripts\python.exe" launcher.py --update & pause
