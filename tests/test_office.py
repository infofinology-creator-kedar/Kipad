"""Word / Excel export and import used by the in-app document editors."""
import io

import docx
import openpyxl

from test_app import H, app, client, setup_admin  # noqa: F401 (fixtures)

HTML = ('<h1 style="text-align:center">कार्यालय</h1><p>क्रमांक <b>123</b> <i>दिनांक</i></p><ol><li>पहला</li><li>दूसरा</li></ol>'
        '<table><tr><th>क्र.</th><th>विवरण</th></tr><tr><td>1</td><td>राशि</td></tr></table><div class="pagebreak"></div><p>दूसरा पेज</p>')


def test_docx_export_and_import_round_trip(client):
    setup_admin(client)
    r = client.post("/api/office/docx", headers=H, json={"title": "परीक्षण", "html": HTML})
    assert r.status_code == 200 and r.mimetype.endswith("wordprocessingml.document")
    d = docx.Document(io.BytesIO(r.data))
    texts = [p.text for p in d.paragraphs]
    assert "कार्यालय" in texts and any("123" in t for t in texts) and "दूसरा पेज" in texts
    assert d.tables and d.tables[0].cell(1, 1).text == "राशि"
    up = client.post("/api/office/import", headers=H, data={"file": (io.BytesIO(r.data), "पत्र.docx")}, content_type="multipart/form-data")
    body = up.get_json()
    assert up.status_code == 200 and body["kind"] == "wdoc" and body["title"] == "पत्र"
    assert "<h1" in body["html"] and "<b>123</b>" in body["html"] and "राशि" in body["html"]


def test_xlsx_export_keeps_formulas_and_import_reads_them(client):
    setup_admin(client)
    sheets = [{"name": "व्यय", "cells": {"A1": {"v": "मद", "b": 1}, "B1": {"v": "राशि"}, "A2": {"v": "वेतन"}, "B2": {"v": 100},
                                          "B3": {"v": "50.5"}, "B4": {"f": "=SUM(B2:B3)", "v": 150.5, "b": 1}}, "widths": {"A": 140}}]
    r = client.post("/api/office/xlsx", headers=H, json={"title": "बजट", "sheets": sheets})
    assert r.status_code == 200
    ws = openpyxl.load_workbook(io.BytesIO(r.data)).active
    assert ws.title == "व्यय" and ws["A1"].value == "मद" and ws["A1"].font.b and ws["B2"].value == 100 and ws["B3"].value == 50.5
    assert ws["B4"].value == "=SUM(B2:B3)"
    up = client.post("/api/office/import", headers=H, data={"file": (io.BytesIO(r.data), "बजट.xlsx")}, content_type="multipart/form-data")
    sh = up.get_json()["sheets"][0]
    assert sh["name"] == "व्यय" and sh["cells"]["B4"]["f"] == "=SUM(B2:B3)" and sh["cells"]["A1"]["b"] == 1


def test_import_csv_and_rejects_others(client):
    setup_admin(client)
    up = client.post("/api/office/import", headers=H, data={"file": (io.BytesIO("नाम,राशि\nक,5\n".encode("utf-8-sig")), "a.csv")},
                     content_type="multipart/form-data")
    assert up.get_json()["sheets"][0]["cells"]["B2"]["v"] == "5"
    bad = client.post("/api/office/import", headers=H, data={"file": (io.BytesIO(b"x"), "a.doc")}, content_type="multipart/form-data")
    assert bad.status_code == 400
    broken = client.post("/api/office/import", headers=H, data={"file": (io.BytesIO(b"not a zip"), "a.docx")}, content_type="multipart/form-data")
    assert broken.status_code == 422


def test_office_needs_login_and_kinds_saved(app, client):
    assert client.post("/api/office/docx", headers=H, json={"html": "<p>x</p>"}).status_code in (302, 401)
    setup_admin(client)
    for kind, body in (("wdoc", {"title": "a", "html": "<p>x</p>"}), ("wsheet", {"title": "b", "sheets": []}),
                       ("ntpc", {"row": "CR-001", "area": 1}), ("apo", {"w": "t1-001", "st": "run"})):
        r = client.put("/api/items/x-" + kind, headers=H, json={"kind": kind, **body})
        assert r.status_code == 200, kind
