import io
import zipfile
import re

import pytest

from dmsection import ai, create_app

H = {"X-Requested-With": "dm-app"}


@pytest.fixture
def app(tmp_path, monkeypatch):
    monkeypatch.setenv("DM_INSTANCE_PATH", str(tmp_path))
    monkeypatch.setenv("DM_AI", "off")
    return create_app({"TESTING": True, "SECRET_KEY": "test"})


@pytest.fixture
def client(app):
    return app.test_client()


def csrf(client, path):
    html = client.get(path).get_data(as_text=True)
    return re.search(r'name="csrf" value="([^"]+)"', html).group(1)


def setup_admin(client):
    token = csrf(client, "/setup")
    r = client.post("/setup", data={"csrf": token, "name": "मुख्य लिपिक", "username": "hc",
                                    "password": "secret123", "password2": "secret123"})
    assert r.status_code == 302
    return client


def test_first_run_redirects_to_setup(client):
    assert client.get("/").headers["Location"].startswith("/login")
    assert client.get("/login").headers["Location"] == "/setup"


def test_setup_then_index(client):
    setup_admin(client)
    r = client.get("/")
    assert r.status_code == 200
    assert "मुख्य लिपिक" in r.get_data(as_text=True)


def test_login_wrong_and_right_password(client):
    setup_admin(client)
    token = csrf(client, "/")  # logout form on the index page
    client.post("/logout", data={"csrf": token})
    token = csrf(client, "/login")
    r = client.post("/login", data={"csrf": token, "username": "hc", "password": "wrong"})
    assert "गलत" in r.get_data(as_text=True)
    r = client.post("/login", data={"csrf": token, "username": "HC", "password": "secret123"})
    assert r.status_code == 302


def test_api_requires_login(client):
    r = client.get("/api/bootstrap")
    assert r.status_code == 401 and r.get_json()["error"] == "login_required"


def test_item_crud_and_change_feed(client):
    setup_admin(client)
    boot = client.get("/api/bootstrap").get_json()
    assert boot["items"] == [] and boot["ai"] is False and boot["user"]["isAdmin"] is True
    cursor = boot["cursor"]

    r = client.put("/api/items/abc1", json={"kind": "inward", "no": "1", "subj": "सत्यापन", "status": "pend"}, headers=H)
    assert r.status_code == 200
    item = r.get_json()["item"]
    assert item["id"] == "abc1" and item["kind"] == "inward" and item["subj"] == "सत्यापन"

    feed = client.get(f"/api/items?since={cursor}").get_json()
    assert [i["id"] for i in feed["items"]] == ["abc1"]
    cursor = feed["cursor"]

    client.put("/api/items/abc1", json={"kind": "inward", "no": "1", "subj": "बदला", "status": "done"}, headers=H)
    assert client.get("/api/bootstrap").get_json()["items"][0]["subj"] == "बदला"

    assert client.delete("/api/items/abc1", headers=H).status_code == 200
    feed = client.get(f"/api/items?since={cursor}").get_json()
    assert feed["items"][0]["deleted"] is True
    assert client.get("/api/bootstrap").get_json()["items"] == []


def test_writes_need_app_header(client):
    setup_admin(client)
    r = client.put("/api/items/x1", json={"kind": "task", "title": "t"})
    assert r.status_code == 400 and r.get_json()["error"] == "csrf"


def test_rejects_bad_kind_and_id(client):
    setup_admin(client)
    assert client.put("/api/items/x1", json={"kind": "hack"}, headers=H).status_code == 400
    assert client.put("/api/items/bad id!", json={"kind": "task"}, headers=H).status_code in (400, 404)


def test_kind_cannot_change(client):
    setup_admin(client)
    client.put("/api/items/k1", json={"kind": "task", "title": "a"}, headers=H)
    assert client.put("/api/items/k1", json={"kind": "letter"}, headers=H).status_code == 409


def test_upload_and_download(client):
    setup_admin(client)
    data = {"file": (io.BytesIO(b"%PDF-1.4 test"), "patra.pdf")}
    r = client.post("/api/upload", data=data, headers=H, content_type="multipart/form-data")
    assert r.status_code == 200
    url = r.get_json()["url"]
    got = client.get(url)
    assert got.status_code == 200 and got.data == b"%PDF-1.4 test"


def test_upload_rejects_scripts(client):
    setup_admin(client)
    data = {"file": (io.BytesIO(b"<script>"), "x.html")}
    r = client.post("/api/upload", data=data, headers=H, content_type="multipart/form-data")
    assert r.status_code == 400


def test_ai_off(client):
    setup_admin(client)
    r = client.post("/api/ai", json={"task": "sum", "text": "पत्र"}, headers=H)
    assert r.status_code == 503 and r.get_json()["error"] == "off"


def test_ai_letter_parses_json(client, monkeypatch):
    setup_admin(client)
    monkeypatch.setenv("DM_AI", "on")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    monkeypatch.setattr(ai, "_ask", lambda prompt, max_tokens=16000: 'यह रहा: {"type":"ज्ञापन","subj":"बैठक","body":"उपरोक्त"}')
    r = client.post("/api/ai", json={"task": "letter", "text": "बैठक का ज्ञापन", "type": "पत्र"}, headers=H)
    d = r.get_json()["data"]
    assert d["type"] == "ज्ञापन" and d["subj"] == "बैठक" and d["cc"] == ""


def test_admin_manages_users(client):
    setup_admin(client)
    token = csrf(client, "/users")
    client.post("/users", data={"csrf": token, "action": "add", "name": "स्थापना लिपिक", "username": "estab",
                                "password": "pass12345"})
    assert "estab" in client.get("/users").get_data(as_text=True)


def test_non_admin_cannot_manage_users(app):
    c = setup_admin(app.test_client())
    token = csrf(c, "/users")
    c.post("/users", data={"csrf": token, "action": "add", "name": "लिपिक", "username": "clerk", "password": "pass12345"})
    other = app.test_client()
    token = csrf(other, "/login")
    other.post("/login", data={"csrf": token, "username": "clerk", "password": "pass12345"})
    assert other.get("/users").status_code == 403
    assert other.get("/api/bootstrap").get_json()["user"]["isAdmin"] is False


def test_ai_hidden_without_credentials(client, monkeypatch, tmp_path):
    setup_admin(client)
    monkeypatch.setenv("DM_AI", "on")
    for k in ("ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_PROFILE"):
        monkeypatch.delenv(k, raising=False)
    monkeypatch.setenv("XDG_CONFIG_HOME", str(tmp_path / "noconfig"))
    assert client.get("/api/bootstrap").get_json()["ai"] is False
    r = client.post("/api/ai", json={"task": "kruti", "text": "dk;kZy;"}, headers=H)
    assert r.status_code == 503 and r.get_json()["error"] == "off"


def test_backup_import_admin_only(app):
    c = setup_admin(app.test_client())
    items = [{"id": "t1", "kind": "task", "title": "पुराना कार्य"}, {"id": "bad", "kind": "nope"}]
    r = c.post("/api/import", json={"items": items}, headers=H)
    assert r.get_json() == {"imported": 1, "skipped": 1}
    assert c.get("/api/bootstrap").get_json()["items"][0]["title"] == "पुराना कार्य"
    token = csrf(c, "/users")
    c.post("/users", data={"csrf": token, "action": "add", "name": "लिपिक", "username": "clerk", "password": "pass12345"})
    other = app.test_client()
    token = csrf(other, "/login")
    other.post("/login", data={"csrf": token, "username": "clerk", "password": "pass12345"})
    assert other.post("/api/import", json={"items": items}, headers=H).status_code == 403


# ---- in-app update button -------------------------------------------------
from dmsection import selfupdate  # noqa: E402

NEW = "b" * 40


@pytest.fixture
def upd(monkeypatch):
    calls = {"apply": [], "restart": 0}
    selfupdate._cache.update(at=0.0, latest=None, error=None)
    monkeypatch.setattr(selfupdate.updater, "enabled", lambda: True)
    monkeypatch.setattr(selfupdate.updater, "current_version", lambda: "a" * 40)
    monkeypatch.setattr(selfupdate.updater, "latest_version", lambda timeout=6: NEW)
    monkeypatch.setattr(selfupdate.updater, "apply", lambda sha, data=None: calls["apply"].append(sha) or False)
    monkeypatch.setattr(selfupdate.updater, "log", lambda m: None)
    monkeypatch.setattr(selfupdate, "_restart_later", lambda: calls.__setitem__("restart", calls["restart"] + 1))
    return calls


def test_update_status_shows_new_version(client, upd):
    setup_admin(client)
    st = client.get("/api/update").get_json()
    assert st["available"] is True and st["latest"] == NEW[:7] and st["canApply"] is True


def test_update_apply_without_self_restart(client, upd):
    setup_admin(client)
    r = client.post("/api/update", headers=H).get_json()
    assert r["ok"] and r["restarting"] is False and upd["apply"] == [NEW] and upd["restart"] == 0


def test_update_apply_restarts_under_serve(app, upd):
    app.config["SELF_RESTART"] = True
    c = setup_admin(app.test_client())
    r = c.post("/api/update", headers=H).get_json()
    assert r["restarting"] is True and upd["restart"] == 1


def test_update_needs_admin_and_header(app, upd):
    c = setup_admin(app.test_client())
    assert c.post("/api/update").status_code == 400  # no X-Requested-With
    token = csrf(c, "/users")
    c.post("/users", data={"csrf": token, "action": "add", "name": "लिपिक", "username": "clerk", "password": "pass12345"})
    other = app.test_client()
    token = csrf(other, "/login")
    other.post("/login", data={"csrf": token, "username": "clerk", "password": "pass12345"})
    assert other.get("/api/update").get_json()["canApply"] is False
    assert other.post("/api/update", headers=H).status_code == 403
    assert upd["apply"] == []


def test_update_when_already_latest(client, upd, monkeypatch):
    setup_admin(client)
    monkeypatch.setattr(selfupdate.updater, "current_version", lambda: NEW)
    assert client.post("/api/update", headers=H).status_code == 409


def test_update_disabled_in_git_checkout(client, monkeypatch):
    setup_admin(client)
    monkeypatch.setattr(selfupdate.updater, "enabled", lambda: False)
    assert client.get("/api/update").get_json()["enabled"] is False


def test_fca_project_with_map_layer(client):
    setup_admin(client)
    layer = {"id": "l1", "name": "proposal", "role": "proposal", "stats": {"areaHa": 114.97},
             "geo": {"type": "FeatureCollection", "features": [{"type": "Feature", "properties": {},
                     "geometry": {"type": "Polygon", "coordinates": [[[83.4, 21.9], [83.41, 21.9], [83.41, 21.91], [83.4, 21.9]]]}}]}}
    body = {"kind": "fcp", "name": "बरौद OCM", "stage": "s1", "conditions": [{"id": "c1", "text": "CA राशि जमा", "status": "pend"}],
            "fin": [], "timeline": [], "layers": [layer], "docs": []}
    r = client.put("/api/items/p1", json=body, headers=H)
    assert r.status_code == 200
    item = client.get("/api/bootstrap").get_json()["items"][0]
    assert item["kind"] == "fcp" and item["layers"][0]["geo"]["features"][0]["geometry"]["type"] == "Polygon"


def test_kml_and_kmz_uploads_allowed(client):
    setup_admin(client)
    for name in ("naksha.kml", "naksha.kmz", "naksha.geojson"):
        data = {"file": (io.BytesIO(b"<kml/>"), name)}
        assert client.post("/api/upload", data=data, headers=H, content_type="multipart/form-data").status_code == 200


def test_update_from_uploaded_zip(app, upd, monkeypatch):
    monkeypatch.setattr(selfupdate, "_is_git_checkout", lambda: False)
    c = setup_admin(app.test_client())
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.comment = NEW.encode()
        z.writestr("Kipad-x/launcher.py", "x")
    r = c.post("/api/update/upload", data={"file": (io.BytesIO(buf.getvalue()), "Kipad.zip")}, headers=H,
               content_type="multipart/form-data")
    assert r.status_code == 200 and r.get_json()["version"] == NEW[:7] and upd["apply"] == [NEW]
    bad = c.post("/api/update/upload", data={"file": (io.BytesIO(b"not a zip"), "x.zip")}, headers=H,
                 content_type="multipart/form-data")
    assert bad.status_code == 400


def test_fra_claims_bulk_import(client):
    setup_admin(client)
    items = [{"id": f"c{i}", "kind": "fra", "type": "ifr", "claimNo": f"IFR/{i:03}", "village": "बरौद", "stage": "recv"} for i in range(50)]
    r = client.post("/api/import", json={"items": items}, headers=H)
    assert r.get_json() == {"imported": 50, "skipped": 0}
    got = [i for i in client.get("/api/bootstrap").get_json()["items"] if i["kind"] == "fra"]
    assert len(got) == 50


def test_working_plan_kinds(client):
    setup_admin(client)
    for kind, body in (("wpplan", {"name": "कार्य आयोजना", "startYear": 2021, "endYear": 2031, "wcs": [{"id": "w1", "name": "सुधार कार्य वृत्त"}]}),
                       ("wpcomp", {"no": "524", "wcs": ["w1"], "history": []}),
                       ("wpcoupe", {"year": 2026, "no": "1", "comps": "524", "stage": "done"}),
                       ("wpdev", {"date": "2026-12-01", "status": "prop"})):
        assert client.put(f"/api/items/{kind}1", json={"kind": kind, **body}, headers=H).status_code == 200
    kinds = sorted(i["kind"] for i in client.get("/api/bootstrap").get_json()["items"])
    assert kinds == ["wpcomp", "wpcoupe", "wpdev", "wpplan"]
