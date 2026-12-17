"""Reading PARIVESH proposal documents into fields."""
from dmsection import parivesh

CAF = """Common Application Form
Proposal Details
Proposal No. FP/CG/MIN/452117/2023
Single Window Number SW/123456/2023
Proposal Name Baroud Open Cast Coal Mining Project
Category of the Proposal Mining
Shape of the Project Non-Linear
Date of Submission 12/03/2024
User Agency Details
Name of the User Agency Chhattisgarh State Power Generation Company Ltd
Category of User Agency State PSU
Address of the User Agency Dangania, Raipur
Name of Applicant R. K. Sharma Designation General Manager
Mobile No. 9876543210
Location Details
State Chhattisgarh
District Raigarh
Division Raigarh
Range Gharghoda
Village(s) Baroud, Jampali, Bijari
Compartment No. 524, 525
Land Details
Total Area Applied (ha.) 125.36
Non-Forest Land (ha.) 4.86
Forest Land (ha.) 120.50
Legal Status of Forest Land Reserved Forest
Number of Trees to be felled 12,345
Area for Compensatory Afforestation (ha.) 241.0
Total cost of the project (Rs.) 1,25,00,00,000
Protected Area : No
"""


def test_extract_reads_caf_fields():
    out = parivesh.extract([{"rel": "CAF_FP-CG-MIN-452117-2023.pdf", "ext": ".pdf", "text": CAF},
                            {"rel": "Stage-I approval.pdf", "ext": ".pdf", "text": "In-principle approval for 118.00 ha forest land"}])
    F = {k: v["v"] for k, v in out["fields"].items()}
    assert F["propNo"] == "FP/CG/MIN/452117/2023" and F["swNo"] == "SW/123456/2023"
    assert F["propName"] == "Baroud Open Cast Coal Mining Project"
    assert F["category"] == "Mining" and F["shape"] == "Non-Linear"
    assert F["submitDate"] == "2024-03-12"
    assert F["agency"] == "Chhattisgarh State Power Generation Company Ltd"
    assert F["agencyType"] == "State PSU" and F["agencyAddress"] == "Dangania, Raipur"
    assert F["applicant"] == "R. K. Sharma" and F["designation"] == "General Manager" and F["mobile"] == "9876543210"
    assert F["state"] == "Chhattisgarh" and F["district"] == "Raigarh" and F["division"] == "Raigarh" and F["range"] == "Gharghoda"
    assert F["villages"] == "Baroud, Jampali, Bijari" and F["compartments"] == "524, 525"
    assert F["areaApplied"] == "125.36" and F["areaForest"] == "120.50" and F["areaNonForest"] == "4.86"
    assert F["legalStatus"] == "Reserved Forest" and F["trees"] == "12345" and F["caArea"] == "241.0"
    assert F["projectCost"] == "1250000000"
    assert out["fields"]["areaForest"]["src"].startswith("CAF")  # the form wins over the approval letter
    assert out["dcats"] == {"CAF_FP-CG-MIN-452117-2023.pdf": "caf", "Stage-I approval.pdf": "approval"}
    assert ["Protected Area", "No", "CAF_FP-CG-MIN-452117-2023.pdf"] in out["kv"]


def test_doc_categories():
    c = parivesh.doc_category
    assert c("KML/boundary.kml", ".kml") == "kml"
    assert c("DGPS Map.pdf", ".pdf") == "dgps"
    assert c("CA Land details.pdf", ".pdf") == "ca"
    assert c("Gram Sabha FRA certificate.pdf", ".pdf") == "fra"
    assert c("Tree enumeration list.xlsx", ".xlsx") == "tree"
    assert c("Cost Benefit Analysis.pdf", ".pdf") == "cba"
    assert c("Undertaking by UA.pdf", ".pdf") == "undert"
    assert c("site_photo.jpg", ".jpg") == "photo"
    assert c("letter 17.pdf", ".pdf", "Site Inspection Report of the DFO") == "site"
    assert c("scan001.pdf", ".pdf", "") == "other"
