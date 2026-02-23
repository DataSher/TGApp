# ⚡ DCS Reporter

A dead-simple Android app for power plant operators.  
They select their station + unit, take a photo of any DCS screen, and the data is automatically:
- 📧 Emailed to the analyst as an Excel report
- 📊 Logged to a master Google Sheet (one row per parameter)

**No technical knowledge required from the operator.**

---

## 📁 Project Structure

```
TGApp/
├── App.tsx
├── app.json
├── eas.json                        ← APK build config
├── package.json
└── src/
    ├── config/
    │   ├── appConfig.ts            ← ★ EDIT THIS FIRST
    │   └── theme.ts
    ├── screens/
    │   └── HomeScreen.tsx          ← Full UI (4 stages)
    └── services/
        ├── claudeService.ts        ← Claude AI extraction
        ├── excelService.ts         ← XLSX generation
        ├── emailService.ts         ← Email with attachment
        └── sheetsService.ts        ← Google Sheets logging
```

---

## 🚀 Step 1 — Edit appConfig.ts

Open `src/config/appConfig.ts` and fill in:

```ts
ANTHROPIC_API_KEY: 'sk-ant-api03-...',        // Your Claude API key
ANALYST_EMAIL:     'you@yourcompany.com',       // Where reports are sent
GOOGLE_SHEETS_WEBHOOK_URL: 'https://script.google.com/macros/s/...',  // See Step 2

STATIONS: [
  {
    id: 'ctps',
    name: 'Chandrapura TPS',
    units: ['Unit 1', 'Unit 2', 'Unit 3', 'Unit 4'],
  },
  {
    id: 'btps',
    name: 'Bokaro TPS',
    units: ['Unit 1', 'Unit 2'],
  },
],
```

---

## 📊 Step 2 — Google Sheets Setup (Free, ~10 minutes)

### 2a. Create the Google Sheet

1. Go to [sheets.google.com](https://sheets.google.com) → create a new sheet
2. Name it: **DCS Data Log**
3. In **Row 1**, add these headers exactly:
   ```
   A: Timestamp
   B: Screen Date
   C: Station
   D: Unit
   E: Screen Type
   F: Section
   G: Parameter
   H: Value
   I: Unit
   J: Alarm
   K: Trip
   L: Status
   ```
4. Copy the **Sheet URL** — you'll need it in step 2b

### 2b. Create the Apps Script Webhook

1. In your Google Sheet, click **Extensions → Apps Script**
2. Delete any existing code and paste this:

```javascript
function doPost(e) {
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    var data = JSON.parse(e.postData.contents);
    var rows = data.rows;

    rows.forEach(function(row) {
      sheet.appendRow([
        row.timestamp,
        row.screen_date,
        row.station,
        row.unit,
        row.screen_type,
        row.section,
        row.parameter,
        row.value,
        row.unit_of_meas,
        row.alarm,
        row.trip,
        row.status
      ]);
    });

    return ContentService
      .createTextOutput(JSON.stringify({ status: 'ok', rows: rows.length }))
      .setMimeType(ContentService.MimeType.JSON);

  } catch(err) {
    return ContentService
      .createTextOutput(JSON.stringify({ status: 'error', message: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
```

3. Click **Save** (name it anything, e.g. "DCS Webhook")
4. Click **Deploy → New deployment**
5. Click the gear icon ⚙ next to "Select type" → choose **Web app**
6. Set:
   - **Execute as:** Me
   - **Who has access:** Anyone
7. Click **Deploy**
8. **Copy the Web App URL** — it looks like:
   `https://script.google.com/macros/s/AKfycb.../exec`
9. Paste this URL into `GOOGLE_SHEETS_WEBHOOK_URL` in `appConfig.ts`

> ⚠️ Every time you edit the Apps Script, you must create a **New Deployment** (not update existing) to get a fresh URL.

---

## 🏗 Step 3 — Build & Install the APK

### For testing (Expo Go — fastest)
```bash
npm install
npx expo start
```
Scan the QR code with **Expo Go** app on any Android phone.

### For production APK (install on any Android phone)

```bash
# Install tools
npm install -g eas-cli
npm install

# Login (create free account at expo.dev)
eas login

# Build APK
eas build --platform android --profile preview
```

- Build takes ~10–15 minutes on Expo's cloud servers
- You'll get a download link for the `.apk` file
- Send the APK to operators via WhatsApp/email — they install it directly

> Enable "Install from unknown sources" on the phone if prompted.

---

## 📱 Operator Instructions (Share this with plant operators)

```
HOW TO USE DCS REPORTER:

1. Open the DCS Reporter app
2. Select your Power Station
3. Select your Unit number
4. Tap the green camera button
5. Point camera at the DCS screen
6. Take a clear photo (make sure all text is readable)
7. Wait 10–20 seconds for "Report Sent!" ✅
8. Done! The analyst has received the data.

Tips:
• Hold the camera steady
• Make sure the screen is not glaring
• Capture the full screen in the frame
• You can take multiple photos of different screens
```

---

## 📊 What the Analyst Receives

### Email
- Subject: `DCS Data Report | Station Name — Unit 1 | TSI & Bearing Temperatures | 02 Feb 2026, 14:35`
- Body: Quick summary with parameter count + any alarm/trip conditions flagged
- Attachment: Excel file with sheets: Summary, All Parameters, + one sheet per section

### Excel Sheets
| Sheet | Contents |
|---|---|
| Summary | Station, unit, screen type, description, notes |
| All Parameters | Every extracted value in one flat table |
| TSI | Only TSI parameters (if present) |
| Vibration | Only vibration data (if present) |
| Bearing Metal Temps | Only bearing temps (if present) |
| *(any section)* | Claude auto-creates sections based on what's on screen |

### Google Sheet (master log)
One row per parameter per photo — across all stations and units.
You can filter by station, unit, date, parameter, or status.
Use Google Sheets charts to trend any parameter over time.

---

## 🔧 Customization

| What to change | Where |
|---|---|
| Add/remove stations or units | `src/config/appConfig.ts` → STATIONS |
| Change analyst email | `src/config/appConfig.ts` → ANALYST_EMAIL |
| Change app name | `src/config/appConfig.ts` → APP_NAME |
| Change colors | `src/config/theme.ts` |
| Change email subject format | `src/services/emailService.ts` |

---

## 🐛 Troubleshooting

| Problem | Solution |
|---|---|
| "API key invalid" | Check key in appConfig.ts — get from console.anthropic.com |
| "No email app found" | Install Gmail on the device |
| "Could not read screen" | Retake photo — ensure screen is bright and in focus |
| Data not appearing in Sheets | Check the webhook URL in appConfig.ts; re-deploy the Apps Script |
| Build fails | Run `npm install` then `eas build` again |
| App won't install on phone | Enable "Install from unknown sources" in Android settings |
