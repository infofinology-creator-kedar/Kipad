"""Claude-powered helpers: letter / notesheet drafts, Kruti Dev conversion, translation, summary.

Credentials come from the environment (ANTHROPIC_API_KEY, or an `ant auth login` profile).
The model is configurable with DM_CLAUDE_MODEL; set DM_AI=off to hide the AI features.
"""
import base64
import json
import os
import re

import anthropic

DEFAULT_MODEL = "claude-opus-5-5"

LETTER_TYPES = ["पत्र", "आदेश", "ज्ञापन", "परिपत्र", "स्मरण पत्र"]

SYSTEM = (
    "You assist the Divisional Forest Office (वनमण्डल कार्यालय) in Chhattisgarh, India. "
    "You write formal Government Hindi (राजभाषा) as used in forest department correspondence. "
    "Never invent letter numbers, file numbers, dates, amounts or names that the user did not give; "
    "write '—' where such a value is needed."
)

TEXT_TASKS = {
    "kruti": (
        "The following text was typed in the legacy Kruti Dev 010 Hindi font (Remington keyboard mapping) "
        "and is now shown as Latin characters. Convert it to correct Unicode Devanagari Hindi, preserving "
        "line breaks, numbers and punctuation (| becomes ।). Reply with only the converted text."
    ),
    "en-hi": (
        "Translate the following into formal Government Hindi (राजभाषा) as used in Indian forest department "
        "correspondence. Keep numbers, file numbers and proper nouns. Reply with only the translation."
    ),
    "hi-en": (
        "Translate the following Hindi into formal official Indian Government English. "
        "Keep numbers and file numbers. Reply with only the translation."
    ),
    "sum": (
        "नीचे के पत्र का सार हिंदी में दें: पहले एक पंक्ति में पत्र किसने किसको क्यों भेजा, फिर 3–6 मुख्य बिंदु, "
        "फिर 'क्या कार्यवाही करनी है' और कोई समय सीमा हो तो वह। सिर्फ़ सार लिखें।"
    ),
}


class AIError(Exception):
    def __init__(self, code, message, status=502):
        super().__init__(message)
        self.code, self.message, self.status = code, message, status


def _credentials_present():
    if os.environ.get("ANTHROPIC_API_KEY") or os.environ.get("ANTHROPIC_AUTH_TOKEN") or os.environ.get("ANTHROPIC_PROFILE"):
        return True
    # A profile saved by `ant auth login`.
    config = os.environ.get("XDG_CONFIG_HOME") or os.path.join(os.path.expanduser("~"), ".config")
    return os.path.isdir(os.path.join(config, "anthropic"))


def enabled():
    if os.environ.get("DM_AI", "on").lower() in ("off", "0", "false", "no"):
        return False
    return _credentials_present()


_client = None


def client():
    global _client
    if _client is None:
        _client = anthropic.Anthropic()
    return _client


def _ask(prompt, max_tokens=16000):
    if not enabled():
        raise AIError("off", "AI सुविधा सर्वर पर चालू नहीं है। व्यवस्थापक ANTHROPIC_API_KEY सेट करें।", 503)
    try:
        response = client().beta.messages.create(
            model=os.environ.get("DM_CLAUDE_MODEL", DEFAULT_MODEL),
            max_tokens=max_tokens,
            system=SYSTEM,
            output_config={"effort": os.environ.get("DM_CLAUDE_EFFORT", "medium")},
            # If the model declines, let the API retry on a suitable fallback model in the same call.
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            messages=[{"role": "user", "content": prompt}],
        )
    except anthropic.AuthenticationError:
        raise AIError("auth", "Claude API की कुंजी गलत है या सेट नहीं है। सर्वर पर ANTHROPIC_API_KEY जाँचें।", 503)
    except anthropic.PermissionDeniedError:
        raise AIError("auth", "इस API कुंजी को यह मॉडल इस्तेमाल करने की अनुमति नहीं है।", 503)
    except anthropic.RateLimitError:
        raise AIError("rate_limited", "अभी बहुत अनुरोध हो गए, एक मिनट बाद कोशिश करें।", 429)
    except anthropic.BadRequestError as e:
        raise AIError("bad_request", "AI अनुरोध स्वीकार नहीं हुआ: " + str(e.message)[:200], 502)
    except anthropic.APIStatusError as e:
        raise AIError("upstream", f"AI सेवा से त्रुटि ({e.status_code}), थोड़ी देर बाद कोशिश करें।", 502)
    except anthropic.APIConnectionError:
        raise AIError("network", "AI सेवा से जुड़ नहीं पाए। सर्वर का इंटरनेट जाँचें।", 502)
    except (anthropic.AnthropicError, TypeError):
        # TypeError: the SDK found no credentials at all.
        raise AIError("auth", "Claude API सेट नहीं है। सर्वर पर ANTHROPIC_API_KEY सेट करें।", 503)

    if response.stop_reason == "refusal":
        raise AIError("refusal", "AI ने यह अनुरोध पूरा नहीं किया। शब्द बदलकर दोबारा कोशिश करें।", 422)
    text = "".join(b.text for b in response.content if b.type == "text").strip()
    if not text:
        raise AIError("empty", "AI से खाली जवाब मिला, दोबारा कोशिश करें।", 502)
    return text


def _json(text):
    start, end = text.find("{"), text.rfind("}")
    if start < 0 or end <= start:
        raise AIError("invalid_json", "AI का जवाब समझ नहीं आया, दोबारा कोशिश करें।", 502)
    try:
        value = json.loads(text[start:end + 1])
    except json.JSONDecodeError:
        raise AIError("invalid_json", "AI का जवाब समझ नहीं आया, दोबारा कोशिश करें।", 502)
    if not isinstance(value, dict):
        raise AIError("invalid_json", "AI का जवाब समझ नहीं आया, दोबारा कोशिश करें।", 502)
    return value


def _str_fields(obj, keys):
    return {k: str(obj.get(k) or "") for k in keys}


def draft_letter(request_text, office, current_type):
    prompt = (
        f"Office: {office}\nThe user wants: {request_text}\nDocument type currently selected: {current_type}.\n"
        "Reply with only a JSON object with these string fields: type (one of पत्र, आदेश, ज्ञापन, परिपत्र, "
        "स्मरण पत्र), to (addressee lines separated by \\n, empty for आदेश), subj, refs (each reference on its "
        "own line, no numbers; empty if none known), body (paragraphs separated by a blank line, start the first "
        "with 'उपरोक्त विषयांतर्गत' when apt), encl (or empty), cc (each recipient on its own line ending with "
        "'की ओर सूचनार्थ।', or empty)."
    )
    out = _str_fields(_json(_ask(prompt)), ["type", "to", "subj", "refs", "body", "encl", "cc"])
    if out["type"] not in LETTER_TYPES:
        out["type"] = current_type if current_type in LETTER_TYPES else "पत्र"
    return out


def draft_note(request_text):
    prompt = (
        f"Write an office note (नोटशीट टीप). Topic: {request_text}\n"
        "Reply with only a JSON object with string fields: subj (विषय, ending with 'बाबत्।' when apt), "
        "paras (2 to 4 paragraphs WITHOUT numbers, separated by a blank line; refer to letters in the style "
        "'पत्राचार पृष्ठ पर अवलोकनीय है'), margin (one line per paragraph like 'पृ.  /प.' or empty), prop (one "
        "closing line like 'अतः प्रकरण अवलोकनार्थ एवं अनुमोदनार्थ सादर प्रस्तुत है।')."
    )
    return _str_fields(_json(_ask(prompt)), ["subj", "paras", "margin", "prop"])


def text_task(task, text):
    if task not in TEXT_TASKS:
        raise AIError("bad_task", "अज्ञात कार्य।", 400)
    return _ask(TEXT_TASKS[task] + "\n\n" + text)


DOC_KINDS = ["inward", "fcp", "fra", "rti", "bill"]
SEC_IDS = ["tech", "exp", "estab", "hc", "campa", "rev", "audit", "rti"]
ISO_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def classify_document(filename, text="", file_bytes=None, media_type=None):
    """Read one office document (PDF / photo / extracted text) and say where it belongs in the app."""
    instr = (
        f"File name: {filename}\n"
        "This document was found in the office's folder. Read it and reply with only a JSON object with string "
        "fields:\n"
        "kind: one of inward (any letter / correspondence received), fcp (Forest Conservation Act diversion "
        "proposal: Stage-I/II, Parivesh, CA land, NPV), fra (Forest Rights Act claim or Section 3(2) work), "
        "rti (Right to Information application or appeal), bill (bill / invoice for payment);\n"
        "sec: the office section that should handle it, one of tech (FCA, FRA, working plan, inspections), "
        "exp (bills, budget), estab (staff: pay, leave, transfer, pension), hc (general / head clerk), "
        "campa (CAMPA works, APO), rev (forest offences, seizures), audit (audit paras), rti;\n"
        "from: the sending office or person (Hindi if the letter is Hindi); lno: the letter number exactly as "
        "written; ldate: the letter date as YYYY-MM-DD; subj: the subject (विषय) in one line; "
        "summary: 1-2 lines in Hindi saying what is asked; due: a reply deadline as YYYY-MM-DD if the letter "
        "gives one; propNo: an FCA / Parivesh proposal number if any (like FP/CG/...); applicant: the RTI "
        "applicant; payee and amount (digits only) for a bill; claimant and village for an FRA claim.\n"
        "Use an empty string for anything the document does not state. Never guess numbers or dates."
    )
    content = []
    if file_bytes is not None and media_type:
        data = base64.standard_b64encode(file_bytes).decode("ascii")
        kind = "document" if media_type == "application/pdf" else "image"
        content.append({"type": kind, "source": {"type": "base64", "media_type": media_type, "data": data}})
    if text:
        instr += "\n\nText taken from the file (may be partial, or typed in the legacy Kruti Dev font):\n" + text[:20000]
    content.append({"type": "text", "text": instr})
    keys = ["kind", "sec", "from", "lno", "ldate", "subj", "summary", "due", "propNo", "applicant", "payee",
            "amount", "claimant", "village"]
    out = _str_fields(_json(_ask(content, max_tokens=8000)), keys)
    if out["kind"] not in DOC_KINDS:
        out["kind"] = "inward"
    if out["sec"] not in SEC_IDS:
        out["sec"] = ""
    for k in ("ldate", "due"):
        if not ISO_DATE.match(out[k]):
            out[k] = ""
    out["amount"] = re.sub(r"[^0-9.]", "", out["amount"])
    return out


PROPOSAL_FIELD_HELP = (
    "propNo (PARIVESH proposal no. like FP/CG/MIN/123456/2024), swNo (Single Window no. like SW/123456/2024), moefNo, "
    "propName, category, shape (Linear / Non-linear), areaApplied, areaForest, areaNonForest, areaTotal (hectares, digits "
    "only), legalStatus, trees (number), agency (user agency name), agencyType, agencyAddress, applicant, designation, "
    "mobile, email, state, district, division, range, tehsil, villages, compartments, protectedArea, caArea (ha), caType, "
    "npv (rupees, digits), projectCost (rupees, digits), employment, submitDate, status, s1Date, s2Date (dates YYYY-MM-DD)"
)


def read_proposal(filename, keys, text="", file_bytes=None, media_type=None):
    """Read a forest-clearance proposal (PARIVESH CAF / Form-A, Part-II, approval letter) into field values."""
    instr = (
        f"File name: {filename}\nThis is a document of a forest clearance (Forest Conservation Act) proposal from the "
        "PARIVESH portal. Reply with only a JSON object whose keys are among: " + PROPOSAL_FIELD_HELP + ". "
        "Include only the keys whose value the document states; copy values exactly, never guess."
    )
    content = []
    if file_bytes is not None and media_type:
        data = base64.standard_b64encode(file_bytes).decode("ascii")
        kind = "document" if media_type == "application/pdf" else "image"
        content.append({"type": kind, "source": {"type": "base64", "media_type": media_type, "data": data}})
    if text:
        instr += "\n\nText taken from the file (may be partial):\n" + text[:30000]
    content.append({"type": "text", "text": instr})
    found = _json(_ask(content, max_tokens=8000))
    return {k: v for k, v in found.items() if k in keys and isinstance(v, (str, int, float)) and str(v).strip()}
