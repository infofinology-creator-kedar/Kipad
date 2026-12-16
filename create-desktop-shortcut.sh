#!/usr/bin/env bash
# DM Section: first-time setup + desktop shortcut (macOS / Linux). Run once: ./create-desktop-shortcut.sh
set -euo pipefail
cd "$(dirname "$0")"
if [ ! -x .venv/bin/python ]; then
  echo "पहली बार सेटअप हो रहा है..."
  python3 -m venv .venv
fi
.venv/bin/python -m pip install --disable-pip-version-check -q -r requirements.txt
.venv/bin/python launcher.py --create-shortcut
