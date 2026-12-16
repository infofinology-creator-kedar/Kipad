"""Windows shortcut logic, exercised with PowerShell/COM replaced by fakes."""
import subprocess
import types

import pytest

import launcher


@pytest.fixture
def win(tmp_path, monkeypatch):
    app = tmp_path / "DM-Section"
    desk = tmp_path / "Desktop"
    app.mkdir()
    desk.mkdir()
    monkeypatch.setattr(launcher, "ROOT", str(app))
    monkeypatch.setattr(launcher, "windows_desktop", lambda: str(desk))
    return types.SimpleNamespace(app=app, desk=desk)


def test_lnk_built_in_ascii_folder_then_moved_to_hindi_name(win, monkeypatch):
    seen = {}

    def fake_make_lnk(path, target, args, workdir, icon):
        seen["path"] = path
        open(path, "wb").write(b"LNK")

    monkeypatch.setattr(launcher, "make_lnk", fake_make_lnk)
    path = launcher.create_windows_shortcut()
    assert launcher.is_ascii(seen["path"])  # WScript.Shell only ever sees an ASCII path
    assert path == str(win.desk / (launcher.SHORTCUT_NAME + ".lnk"))
    assert (win.desk / (launcher.SHORTCUT_NAME + ".lnk")).read_bytes() == b"LNK"


def test_replaces_old_shortcut(win, monkeypatch):
    (win.desk / "DM Section.lnk").write_bytes(b"old")
    monkeypatch.setattr(launcher, "make_lnk", lambda p, *a: open(p, "wb").write(b"new"))
    launcher.create_windows_shortcut()
    assert not (win.desk / "DM Section.lnk").exists()
    assert (win.desk / (launcher.SHORTCUT_NAME + ".lnk")).read_bytes() == b"new"


def test_falls_back_to_cmd_when_powershell_blocked(win, monkeypatch):
    def blocked(*a):
        raise RuntimeError("Cannot create type. Only core types are supported in this language mode.")

    monkeypatch.setattr(launcher, "make_lnk", blocked)
    path = launcher.create_windows_shortcut()
    assert path.endswith("DM Section.cmd")
    text = (win.desk / "DM Section.cmd").read_text(encoding="utf-8")
    assert "launcher.py" in text and text.startswith("@echo off")


def test_make_lnk_fails_when_powershell_exits_0_without_file(tmp_path, monkeypatch):
    monkeypatch.setattr(subprocess, "run", lambda *a, **k: types.SimpleNamespace(returncode=0, stdout="", stderr=""))
    with pytest.raises(RuntimeError):
        launcher.make_lnk(str(tmp_path / "x.lnk"), "t", "a", "w", "i")


def test_create_shortcut_reports_success_and_logs(win, monkeypatch):
    monkeypatch.setattr(launcher, "IS_WIN", True)
    monkeypatch.setattr(launcher, "make_lnk", lambda p, *a: open(p, "wb").write(b"LNK"))
    assert launcher.create_shortcut() == 0
    log = (win.app / "shortcut-log.txt").read_text(encoding="utf-8")
    assert "Desktop shortcut ready" in log
