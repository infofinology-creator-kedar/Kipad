# DFO Office DM Section Management

रायगढ़ वनमण्डल कार्यालय के लिए Flask वेब ऐप। ऑफिस के एक कंप्यूटर पर चलाएँ, फिर ऑफिस WiFi से iPad, फ़ोन या किसी भी कंप्यूटर के ब्राउज़र में खोलें। सभी साथी अपने-अपने खाते से लॉगिन करते हैं और एक ही डेटा पर काम करते हैं।

A Flask web app for the Divisional Forest Office: registers, letters, notesheets and section-wise tracking, shared by everyone on the office network.

## क्या-क्या है

| हिस्सा | फ़ंक्शन |
|---|---|
| **डैशबोर्ड** | निकल चुकी तारीखें, लंबित कार्य/आवक/RTI, अगले 14 दिन, "ध्यान दें", शाखा-वार स्थिति |
| **8 शाखाएँ** | तकनीकी, व्यय, स्थापना, मुख्य लिपिक, कैम्पा, राजस्व, अंकेक्षण, सूचना का अधिकार। हर शाखा के आवक, कार्य और रजिस्टर |
| **लेखन** | पत्र / आदेश / ज्ञापन / परिपत्र / स्मरण पत्र, नोटशीट, Word (.doc) फ़ाइल, फ़ॉर्मेट सहित कॉपी |
| **रजिस्टर** | आवक (PDF/फ़ोटो संलग्न), जावक (जवाब अपेक्षित, स्मरण), नस्ती, RTI, कोर्ट/वि.स. प्रश्न, FC प्रकरण, मौका निरीक्षण, देयक, स्थापना प्रकरण, कैम्पा कार्य, वन अपराध (POR), ऑडिट कंडिकाएँ, अवकाश, बैठक, फ़ोन/पता डायरी |
| **AI (वैकल्पिक)** | पत्र/नोटशीट का मसौदा, Kruti Dev → Unicode, अनुवाद, सार (Claude API से) |
| **अन्य** | हर रजिस्टर का Excel (.csv), कैलेंडर (.ics) रिमाइंडर, पूरा JSON बैकअप और वापस लाना, उपयोगकर्ता प्रबंधन |

## सर्वर पर लगाना (Windows या Linux)

ज़रूरत: Python 3.10 या नया।

```bash
# 1. कोड लें और फ़ोल्डर में जाएँ
cd Kipad

# 2. वर्चुअल एनवायरनमेंट और पैकेज
python -m venv .venv
# Windows:  .venv\Scripts\activate
# Linux/Mac: source .venv/bin/activate
pip install -r requirements.txt

# 3. चलाएँ
python serve.py
```

अब इसी कंप्यूटर पर `http://localhost:5000` खोलें। पहली बार **सेटअप** पेज आएगा, वहाँ व्यवस्थापक (admin) का खाता बनाएँ।

### डेस्कटॉप शॉर्टकट (डबल-क्लिक से खोलें)

**Windows:** फ़ोल्डर में `create-desktop-shortcut.bat` पर एक बार डबल-क्लिक करें। पहली बार ये ज़रूरी पैकेज install करता है (1–2 मिनट, इंटरनेट चाहिए), फिर डेस्कटॉप पर **DM Section (रायगढ़ वनमण्डल)** नाम का शॉर्टकट बना देता है।

उसके बाद रोज़ बस उस शॉर्टकट पर डबल-क्लिक करें:
* सर्वर पहले से नहीं चल रहा तो अपने-आप चालू होगा (टास्कबार में छोटी की हुई "DM Section Server" खिड़की)।
* ऐप Edge या Chrome की अलग खिड़की में खुलेगा, बिना टैब और पता-पट्टी के। दोबारा डबल-क्लिक करने पर दूसरा सर्वर नहीं बनता।
* ऐप बंद करना हो तो टास्कबार से "DM Section Server" खिड़की बंद करें। ऐप वाली खिड़की बंद करने से सर्वर चलता रहता है, ताकि iPad और बाकी साथी काम करते रहें।
* कुछ गड़बड़ हो तो `start-dm-section.bat` चलाएँ, वह गलती का संदेश दिखाता है।

**Mac / Linux:** `./create-desktop-shortcut.sh` एक बार चलाएँ। Mac पर डेस्कटॉप पर `.command` फ़ाइल बनती है, Linux पर `.desktop` launcher। Mac पर पोर्ट 5000 अक्सर AirPlay घेरता है, तब `DM_PORT=5050` रखें।

अलग खिड़की की जगह सामान्य ब्राउज़र टैब चाहिए तो `DM_APP_WINDOW=0` सेट करें।

### अपने-आप अपडेट

ऑफिस वाला कंप्यूटर इस GitHub branch (`claude/zen-davinci-53014u`) से नया कोड अपने-आप ले लेता है:

* शॉर्टकट पर डबल-क्लिक करते ही ऐप GitHub पर नया version देखता है। सर्वर बंद हो तो अपडेट तुरंत लग जाता है। सर्वर चल रहा हो तो पूछता है: "नया अपडेट आया है, अभी लगाएँ?"
* तुरंत अपडेट चाहिए तो `update-dm-section.bat` पर डबल-क्लिक करें।
* अपडेट सिर्फ़ कोड बदलता है। `instance\` (डेटाबेस और संलग्न फ़ाइलें) और `.venv\` को कभी नहीं छूता। हर अपडेट `update-log.txt` में लिखा जाता है।
* इंटरनेट न हो तो ऐप पुराने version से ही चलता रहता है।
* बंद करना हो तो `DM_AUTO_UPDATE=0` सेट करें। किसी दूसरी branch या repo के लिए `DM_UPDATE_BRANCH` / `DM_UPDATE_REPO`।
* ध्यान रखें: जो भी इस GitHub repo में बदलाव push कर सकता है, उसका कोड ऑफिस कंप्यूटर पर चलेगा। GitHub खाते पर मज़बूत पासवर्ड और two-factor login रखें।

### iPad / दूसरे कंप्यूटर से खोलना

1. सर्वर कंप्यूटर का IP पता देखें: Windows में `ipconfig` (IPv4 Address), Linux में `hostname -I`। जैसे `192.168.1.20`।
2. iPad उसी WiFi पर हो, Safari में खोलें: `http://192.168.1.20:5000`
3. Share → **Add to Home Screen** से ऐप की तरह आइकन बना लें।
4. Windows Firewall पूछे तो **Private network** पर अनुमति दें।

### साथियों के खाते

ऐप में ऊपर दाईं तरफ़ 👤 → **उपयोगकर्ता प्रबंधन** से खाते जोड़ें, पासवर्ड बदलें या हटाएँ। कमांड लाइन से भी:

```bash
flask --app dmsection create-user estab --name "स्थापना लिपिक"          # सामान्य खाता
flask --app dmsection create-user dfo --name "वनमण्डलाधिकारी" --admin  # व्यवस्थापक
```

## दस्तावेज़ केंद्र (Word / Excel)

मेनू → **दस्तावेज़ केंद्र (Word / Excel)**। ऐप के अंदर ही:

- **Word जैसा editor:** बोल्ड / इटैलिक / रेखांकन, फ़ॉन्ट और आकार, रंग, संरेखण, सूची, तालिका, नया पेज, खोजें और बदलें, प्रिंट / PDF।
  शासकीय पत्र, आदेश, ज्ञापन, बैठक कार्यवृत्त और प्रगति प्रतिवेदन के templates। हर बदलाव अपने-आप सहेजा जाता है।
- **Excel जैसी शीट:** formulas (SUM, AVERAGE, MIN, MAX, COUNT, COUNTIF, SUMIF, IF, IFERROR, ROUND …), कई शीट,
  पंक्ति / कॉलम जोड़ना-हटाना, क्रम से लगाना, Excel से कॉपी करके चिपकाना। बजट, मासिक प्रगति, उपस्थिति, भंडार और वाहन लॉग बुक के templates।
- **.docx / .xlsx** में डाउनलोड (formulas बने रहते हैं) और अपनी .docx / .xlsx / .csv फ़ाइल खोलकर बदलना।

## NTPC तलाईपाली और Campa APO 2026-27

तकनीकी शाखा → **NTPC तलाईपाली हस्तांतरण** और कैम्पा शाखा → **Campa APO 2026-27**, PDF रिपोर्ट के साथ (PDF ऐप में ही बनती है, इंटरनेट नहीं चाहिए)।

## फ़ोल्डर से दस्तावेज़ आयात

मेनू → **अन्य → फ़ोल्डर से आयात** (सिर्फ़ admin)। सर्वर कंप्यूटर के किसी फ़ोल्डर या फ़ाइल का पता paste करें,
जैसे `C:\Users\DELL\Documents\आवक पत्र 2026` (File Explorer में Shift + Right-click → Copy as path)।

- पढ़ी जाने वाली फ़ाइलें: PDF, Word (.docx), Excel (.xlsx), CSV, TXT, फ़ोटो, KML/KMZ/GeoJSON। एक बार में 400 फ़ाइलें तक।
- हर फ़ाइल से पत्र क्रमांक, दिनांक, प्रेषक, विषय और FCA प्रस्ताव क्र. निकाला जाता है और सुझाया जाता है कि वो कहाँ जाए:
  नया आवक पत्र, FCA प्रकरण में दस्तावेज़ / नक्शा परत, नया FCA प्रकरण, FRA दावा, RTI आवेदन या देयक।
- स्कैन PDF, फ़ोटो और Kruti Dev वाले पत्र **AI से पढ़ें** बटन से पढ़े जाते हैं (`ANTHROPIC_API_KEY` चाहिए)।
- **FCA प्रकरण फ़ोल्डर** मोड: मुख्य फ़ोल्डर (जैसे `…\FCA Cases Data\Parivesh 2.0`) का हर सब-फ़ोल्डर एक प्रकरण बनता है,
  चुने हुए टैब (Offline / Parivesh-1 / Parivesh-2) में। प्रस्ताव क्र., SW क्र., उपयोगकर्ता अभिकरण, वन भूमि, ग्राम, श्रेणी और
  चरण दस्तावेज़ों से निकलते हैं; KML नक्शा परत बनती है। पहले से मौजूद प्रकरण (उसी प्रस्ताव क्र.) में सिर्फ़ नई फ़ाइलें जुड़ती हैं।
- मूल फ़ाइलें नहीं बदलतीं, ऐप उनकी कॉपी `instance/uploads` में रखता है। एक बार आयात हुई फ़ाइल दोबारा नहीं आती (SHA-1 से पहचान)।

## Parivesh विवरण (हर FCA प्रकरण में)

प्रकरण खोलते ही पहला टैब **Parivesh विवरण** है। वहाँ प्रकरण के दस्तावेज़ (CAF / Form-A, KML, DGPS, CA, FRA, स्वीकृति पत्र…)
अपलोड करें, ऐप सब पढ़कर Parivesh जैसे खाने भरता है: प्रस्ताव क्र., Single Window क्र., नाम, श्रेणी, आकार, आवेदित / वन /
गैर-वन क्षेत्र, वैधानिक स्थिति, वृक्ष, उपयोगकर्ता अभिकरण, स्थान, CA भूमि, NPV, लागत, तारीखें। हर मान के नीचे वो दस्तावेज़
दिखता है जिससे वो मिला। साथ में दस्तावेज़ चेकलिस्ट (10 मुख्य दस्तावेज़) और अपने-आप जाँच (KML बनाम दर्ज क्षेत्र, CA पर्याप्त है या नहीं,
दस्तावेज़ों में अलग-अलग मान, छूटे दस्तावेज़)। स्कैन PDF के लिए **AI से प्रस्ताव पढ़ें** (ANTHROPIC_API_KEY चाहिए)।

## सेटिंग (environment variables)

| नाम | काम | डिफ़ॉल्ट |
|---|---|---|
| `DM_PORT`, `DM_HOST` | सर्वर का पोर्ट और पता | `5000`, `0.0.0.0` |
| `DM_OFFICE_NAME` | ऊपर दिखने वाला कार्यालय का नाम | `कार्यालय रायगढ़ वनमण्डल, रायगढ़ (छ.ग.)` |
| `DM_INSTANCE_PATH` | डेटाबेस और संलग्न फ़ाइलों का फ़ोल्डर | `instance/` |
| `DM_SECRET_KEY` | लॉगिन कुकी की गुप्त कुंजी | पहली बार अपने-आप बनती है (`instance/secret_key`) |
| `DM_SECURE_COOKIES` | HTTPS के पीछे चलाएँ तो `1` | `0` |
| `ANTHROPIC_API_KEY` | AI सुविधा के लिए Claude API कुंजी | — (बिना कुंजी AI बटन बंद रहते हैं) |
| `DM_CLAUDE_MODEL`, `DM_CLAUDE_EFFORT` | AI मॉडल और effort | `claude-opus-5-5`, `medium` |
| `DM_AI` | `off` करें तो AI पूरी तरह बंद | `on` |

### AI चालू करना

AI वैकल्पिक है, इसके बिना बाकी सब चलता है। चालू करने के लिए सर्वर कंप्यूटर पर Anthropic API से साइन-इन करें:

```bash
ant auth login        # या ANTHROPIC_API_KEY सेट करें
```

Windows पर कुंजी सेट करने के लिए: `setx ANTHROPIC_API_KEY "..."`, फिर नया Command Prompt खोलकर `python serve.py` चलाएँ। AI का इस्तेमाल Anthropic के API बिल में जुड़ता है। मसौदे भेजने से पहले हमेशा पढ़ लें। AI पत्र क्रमांक या तारीख खुद नहीं भरता, उनकी जगह "—" लिखता है।

## बैकअप

* **कैलेंडर और बैकअप** पेज → **पूरा बैकअप डाउनलोड (.json)**। हर हफ़्ते एक बार लें।
* व्यवस्थापक उसी पेज से **बैकअप वापस लाएँ** कर सकते हैं।
* पूरी सुरक्षा के लिए सर्वर बंद करके `instance/` फ़ोल्डर (डेटाबेस `dm.sqlite3` और `uploads/`) की कॉपी पेन ड्राइव पर रखें।

## सुरक्षा

* हर अनुरोध पर लॉगिन ज़रूरी है। पासवर्ड hash करके रखे जाते हैं, और फ़ॉर्म/API पर CSRF से बचाव है।
* ऐप को सिर्फ़ ऑफिस नेटवर्क पर रखें। इंटरनेट पर खोलना हो तो HTTPS वाले reverse proxy (जैसे Caddy या nginx) के पीछे चलाएँ और `DM_SECURE_COOKIES=1` रखें।
* "फ़ॉर्मेट सहित कॉपी" ब्राउज़र सिर्फ़ HTTPS या localhost पर पूरा करने देता है। सादे `http://192.168…` पते पर पत्र चुना हुआ मिलेगा, तब Copy दबाएँ।

## डेवलपमेंट

```bash
pip install -r requirements-dev.txt
python -m pytest -q                               # tests
flask --app dmsection run --debug --port 5000     # auto-reload dev server
```

```
dmsection/
  __init__.py     app factory, settings
  db.py           SQLite + CLI (init-db, create-user)
  schema.sql      tables: users, items, uploads
  auth.py         login, setup, users, password
  api.py          JSON API: items + change feed, upload, import, AI
  ai.py           Claude API prompts (letter, note, Kruti Dev, translate, summary)
  templates/      index.html (app), login/setup/users/password pages
  static/         css/app.css, js/app.js, icons
serve.py          production server (waitress)
launcher.py       desktop shortcut target: updates from GitHub, starts the server if needed, opens the app window
updater.py        self-update: downloads the newest commit of the branch, never touches instance/ or .venv/
update-dm-section.bat               update now and open the app
create-desktop-shortcut.bat / .sh   one-time setup + desktop shortcut
start-dm-section.bat                same as the shortcut, with a console for error messages
tests/            pytest
```

हर रिकॉर्ड `items` तालिका में एक JSON पंक्ति है (`kind` बताता है कि वह किस रजिस्टर का है)। ब्राउज़र हर 20 सेकंड में `/api/items?since=…` से बदलाव लेता है, इसलिए एक साथी का बदलाव बाकी सबको अपने-आप दिखता है।
