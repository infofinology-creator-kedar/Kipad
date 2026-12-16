import io
import zipfile

import pytest

import launcher
import updater

SHA = "a" * 40


def make_zip(files):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        for name, data in files.items():
            z.writestr(f"Kipad-{SHA}/{name}", data)
    return buf.getvalue()


@pytest.fixture
def install(tmp_path, monkeypatch):
    monkeypatch.setattr(updater, "ROOT", str(tmp_path))
    (tmp_path / "instance").mkdir()
    (tmp_path / "instance" / "dm.sqlite3").write_bytes(b"OFFICE DATA")
    (tmp_path / "requirements.txt").write_text("Flask\n")
    (tmp_path / "launcher.py").write_text("old")
    return tmp_path


def test_apply_updates_code_and_keeps_data(install):
    data = make_zip({
        "launcher.py": "new launcher",
        "dmsection/static/js/app.js": "js",
        "start-dm-section.bat": "@echo off\npause\n",
        "requirements.txt": "Flask\n",
        "instance/dm.sqlite3": "EMPTY",          # must never replace office data
        ".venv/bin/python": "x",                 # must never touch the environment
    })
    changed_reqs = updater.apply(SHA, data)
    assert changed_reqs is False
    assert (install / "launcher.py").read_text() == "new launcher"
    assert (install / "dmsection/static/js/app.js").read_text() == "js"
    assert (install / "instance/dm.sqlite3").read_bytes() == b"OFFICE DATA"
    assert not (install / ".venv").exists()
    assert (install / "start-dm-section.bat").read_bytes() == b"@echo off\r\npause\r\n"
    assert updater.current_version() == SHA


def test_apply_reports_requirement_changes(install):
    assert updater.apply(SHA, make_zip({"launcher.py": "x", "requirements.txt": "Flask\nwaitress\n"})) is True


def test_apply_skips_path_traversal(install, tmp_path):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr(f"Kipad-{SHA}/launcher.py", "x")
        z.writestr(f"Kipad-{SHA}/../evil.txt", "bad")
    updater.apply(SHA, buf.getvalue())
    assert not (tmp_path.parent / "evil.txt").exists()


def test_apply_rejects_unrelated_archive(install):
    with pytest.raises(RuntimeError):
        updater.apply(SHA, make_zip({"README.md": "other project"}))


def test_available_compares_versions(install, monkeypatch):
    monkeypatch.setattr(updater, "enabled", lambda: True)
    monkeypatch.setattr(updater, "latest_version", lambda timeout=6: SHA)
    assert updater.available() == SHA
    (install / ".dm-version").write_text(SHA)
    assert updater.available() is None


def test_available_is_quiet_when_offline(install, monkeypatch):
    monkeypatch.setattr(updater, "enabled", lambda: True)

    def offline(timeout=6):
        raise OSError("no network")

    monkeypatch.setattr(updater, "latest_version", offline)
    assert updater.available() is None


def test_git_checkout_never_self_updates(install):
    (install / ".git").mkdir()
    assert updater.enabled() is False


def test_launcher_applies_update_when_server_not_running(monkeypatch):
    calls = []
    monkeypatch.setattr(updater, "available", lambda: SHA)
    monkeypatch.setattr(updater, "apply", lambda sha: calls.append(sha) or False)
    assert launcher.update_if_available(running=False) is False
    assert calls == [SHA]


def test_launcher_asks_before_stopping_running_server(monkeypatch):
    calls = []
    monkeypatch.setattr(updater, "available", lambda: SHA)
    monkeypatch.setattr(updater, "apply", lambda sha: calls.append(sha) or False)
    monkeypatch.setattr(launcher, "ask_yes_no", lambda m: False)
    assert launcher.update_if_available(running=True) is True
    assert calls == []
