"""Folder import: scanning a folder on the server, guessing fields, and copying files into uploads."""
import zipfile

import pytest

from dmsection import docimport
from test_app import H, app, client, csrf, setup_admin  # noqa: F401 (fixtures)

LETTER = """कार्यालय मुख्य वन संरक्षक, बिलासपुर वृत्त, बिलासपुर (छ.ग.)
क्रमांक/मा.चि./2026/4521 बिलासपुर, दिनांक 05/12/2026
प्रति,
वनमण्डलाधिकारी, रायगढ़ वनमण्डल, रायगढ़
विषय:- एस.ई.सी.एल. बरौद ओपन कास्ट परियोजना हेतु वन भूमि व्यपवर्तन प्रस्ताव
FP/CG/MIN/123456/2024 में Stage-II शर्तों के पालन प्रतिवेदन बाबत्।
संदर्भ:- आपका पत्र क्र. 1703 दिनांक 20/11/2026
उपरोक्त विषयांतर्गत वन संरक्षण अधिनियम के अंतर्गत क्षतिपूर्ति वृक्षारोपण की जानकारी भेजें।"""


def make_docx(path, text):
    paras = "".join(f"<w:p><w:r><w:t>{line}</w:t></w:r></w:p>" for line in text.split("\n"))
    xml = ('<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/'
           'wordprocessingml/2006/main"><w:body>' + paras + "</w:body></w:document>")
    with zipfile.ZipFile(path, "w") as z:
        z.writestr("[Content_Types].xml", "<Types/>")
        z.writestr("word/document.xml", xml)


def make_pdf(path, lines):
    """A one-page PDF with plain Latin text (enough to test extraction)."""
    stream = "BT /F1 12 Tf 50 750 Td " + " ".join(f"({l}) Tj 0 -16 Td" for l in lines) + " ET"
    objs = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
            "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
            "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
            f"<< /Length {len(stream)} >>\nstream\n{stream}\nendstream"]
    out, offs = b"%PDF-1.4\n", []
    for i, o in enumerate(objs, 1):
        offs.append(len(out))
        out += f"{i} 0 obj\n{o}\nendobj\n".encode()
    xref = len(out)
    out += f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode()
    out += "".join(f"{o:010d} 00000 n \n" for o in offs).encode()
    out += f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF".encode()
    path.write_bytes(out)


@pytest.fixture
def folder(tmp_path):
    d = tmp_path / "आवक पत्र 2026"
    (d / "अंदर").mkdir(parents=True)
    make_docx(d / "cf-letter.docx", LETTER)
    (d / "rti.txt").write_text("सूचना का अधिकार अधिनियम 2005 के अंतर्गत आवेदन\nविषय: वर्ष 2025-26 में हुए वृक्षारोपण की जानकारी\n"
                               "आवेदक: रमेश कुमार\nदिनांक 02-12-2026", encoding="utf-8")
    make_pdf(d / "bill.pdf", ["Shree Stationers, Raigarh", "TAX INVOICE  GSTIN 22ABCDE1234F1Z5", "Bill No: INV/2026/77  Dated: 10/12/2026",
                              "Subject: Supply of office stationery"])
    (d / "अंदर" / "kruti.txt").write_text("dk;kZy; ou e.Mykf/kdkjh] jk;x<+\nfnukad 01@12@2026\nfo\"k; % vodk'k", encoding="utf-8")
    (d / "अंदर" / "boundary.kml").write_text('<kml><Placemark><name>प्रस्तावित भूमि</name><Polygon><outerBoundaryIs><LinearRing>'
                                             '<coordinates>83.3,21.9 83.31,21.9 83.31,21.91 83.3,21.9</coordinates></LinearRing>'
                                             '</outerBoundaryIs></Polygon></Placemark></kml>', encoding="utf-8")
    (d / "~$temp.docx").write_bytes(b"lock file")
    (d / "notes.exe").write_bytes(b"MZ")
    return d


def scan(client, path, recursive=True):
    return client.post("/api/docs/scan", headers=H, json={"path": str(path), "recursive": recursive})


def test_guess_reads_letter_fields():
    g = docimport.guess("x.docx", LETTER)
    assert g["kind"] == "fcp" and g["sec"] == "tech"
    assert g["lno"] == "मा.चि./2026/4521"
    assert g["ldate"] == "2026-12-05"
    assert g["subj"].startswith("एस.ई.सी.एल. बरौद") and "Stage-II" in g["subj"]
    assert g["from"].startswith("मुख्य वन संरक्षक")
    assert g["propNo"] == "FP/CG/MIN/123456/2024"
    assert g["conf"] == "high"


def test_scan_folder(client, folder):
    setup_admin(client)
    r = scan(client, folder)
    assert r.status_code == 200, r.get_json()
    files = {f["name"]: f for f in r.get_json()["files"]}
    assert set(files) == {"cf-letter.docx", "rti.txt", "bill.pdf", "kruti.txt", "boundary.kml"}
    assert files["cf-letter.docx"]["guess"]["kind"] == "fcp"
    assert files["rti.txt"]["guess"]["kind"] == "rti" and files["rti.txt"]["guess"]["ldate"] == "2026-12-02"
    bill = files["bill.pdf"]
    assert "INV/2026/77" in bill["text"] and bill["guess"]["kind"] == "bill" and bill["guess"]["ldate"] == "2026-12-10"
    assert bill["guess"]["payee"] == "Shree Stationers, Raigarh"
    assert files["rti.txt"]["guess"]["applicant"] == "रमेश कुमार"
    assert files["rti.txt"]["guess"]["subj"] == "वर्ष 2025-26 में हुए वृक्षारोपण की जानकारी"
    assert files["kruti.txt"]["kruti"] is True
    assert files["boundary.kml"]["guess"]["kind"] == "layer"
    assert len(files["rti.txt"]["hash"]) == 40
    # Without sub-folders only the top level is read.
    top = {f["name"] for f in scan(client, folder, recursive=False).get_json()["files"]}
    assert "kruti.txt" not in top and "rti.txt" in top


def test_scan_errors_and_admin_only(app, client, folder):
    setup_admin(client)
    assert scan(client, folder / "missing").status_code == 404
    assert scan(client, folder / "notes.exe").status_code == 400
    assert client.post("/api/docs/scan", json={"path": str(folder)}).status_code == 400  # no app header
    token = csrf(client, "/users")
    client.post("/users", data={"csrf": token, "action": "add", "name": "लिपिक", "username": "clerk", "password": "pass12345"})
    other = app.test_client()
    other.post("/login", data={"csrf": csrf(other, "/login"), "username": "clerk", "password": "pass12345"})
    assert scan(other, folder).status_code == 403


def test_ingest_copies_file_and_stays_inside_root(client, folder, tmp_path):
    setup_admin(client)
    r = client.post("/api/docs/ingest", headers=H, json={"root": str(folder), "path": str(folder / "rti.txt")})
    assert r.status_code == 200
    got = client.get(r.get_json()["url"])
    assert got.status_code == 200 and "सूचना का अधिकार" in got.get_data(as_text=True)
    assert (folder / "rti.txt").exists()  # the original stays where it was
    outside = tmp_path / "secret.txt"
    outside.write_text("x")
    bad = client.post("/api/docs/ingest", headers=H, json={"root": str(folder), "path": str(folder / ".." / "secret.txt")})
    assert bad.status_code == 404


def test_ai_read_needs_ai(client, folder):
    setup_admin(client)
    r = client.post("/api/docs/ai", headers=H, json={"root": str(folder), "path": str(folder / "bill.pdf")})
    assert r.status_code == 503


def test_files_without_text_do_not_break_the_scan(client, tmp_path):
    """Regression: a photo, an old .doc or a scanned PDF (no text) used to give 'सर्वर त्रुटि (500)'."""
    setup_admin(client)
    d = tmp_path / "mixed"
    d.mkdir()
    (d / "photo.jpg").write_bytes(b"\xff\xd8\xff\xe0" + b"0" * 100)
    (d / "old.doc").write_bytes(b"\xd0\xcf\x11\xe0" + b"0" * 100)
    make_pdf(d / "scan.pdf", [])
    (d / "broken.pdf").write_bytes(b"%PDF-1.4 not really")
    r = scan(client, d)
    assert r.status_code == 200, r.get_json()
    files = {f["name"]: f for f in r.get_json()["files"]}
    assert files["photo.jpg"]["noText"] and files["old.doc"]["noText"]
    assert files["scan.pdf"]["scanned"]
    assert len(files) == 4


def make_case(d, folder, form_lines, extra=()):
    c = d / folder
    c.mkdir(parents=True)
    make_pdf(c / "Form-A.pdf", form_lines)
    for name in extra:
        if name.endswith(".kml"):
            (c / name).write_text('<kml><Placemark><Polygon><outerBoundaryIs><LinearRing><coordinates>83.3,21.9 83.31,21.9 '
                                  '83.31,21.91 83.3,21.9</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></kml>')
        else:
            make_pdf(c / name, ["Letter"])
    return c


def test_case_folders(client, tmp_path):
    setup_admin(client)
    root = tmp_path / "Parivesh 2.0"
    make_case(root, "FP-CG-MIN-452117-2023 Baroud OCP", [
        "Proposal No. FP/CG/MIN/452117/2023  Single Window No. SW/123456/2023",
        "Name of the User Agency: South Eastern Coalfields Limited",
        "Area of forest land proposed for diversion (in ha.): 125.36",
        "Name of Village(s): Baroud, Jampali", "Category: Mining of coal (open cast)"],
        ["Stage-I Approval.pdf", "CA land.kml"])
    make_case(root, "Kharsia Road", ["Proposal No. FP/CG/ROAD/500321/2024", "User Agency: PWD Raigarh",
                                     "Widening of road, forest land 3.2 ha"])
    (root / "readme.txt").write_text("x")
    r = client.post("/api/docs/cases", headers=H, json={"path": str(root)})
    assert r.status_code == 200
    body = r.get_json()
    assert [c["name"] for c in body["cases"]] == ["FP-CG-MIN-452117-2023 Baroud OCP", "Kharsia Road"]
    assert body["cases"][0]["files"] == 3 and body["loose"] == 1
    one = client.post("/api/docs/scan", headers=H, json={"path": body["cases"][0]["path"], "recursive": True, "case": True}).get_json()["case"]
    assert one["propNo"] == "FP/CG/MIN/452117/2023" and one["swNo"] == "SW/123456/2023"
    assert one["agency"] == "South Eastern Coalfields Limited"
    assert one["areaForest"] == "125.36" and one["villages"] == "Baroud, Jampali"
    assert one["cat"] == "mining" and one["stage"] == "s1"
    assert one["name"] == "Baroud OCP"
    two = client.post("/api/docs/scan", headers=H, json={"path": body["cases"][1]["path"], "recursive": True, "case": True}).get_json()["case"]
    assert two["propNo"] == "FP/CG/ROAD/500321/2024" and two["cat"] == "road" and two["areaForest"] == "3.2"
    assert two["agency"] == "PWD Raigarh" and two["stage"] == "draft" and two["name"] == "Kharsia Road"
    assert client.post("/api/docs/cases", headers=H, json={"path": str(root / "nope")}).status_code == 404
