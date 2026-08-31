# Google Apps Script deployment

The frontend only displays its success screen after the Apps Script response explicitly confirms that `appendRow` and `SpreadsheetApp.flush()` completed. This prevents Google sign-in pages and caught backend errors from being mistaken for successful votes.

## Required deployment settings

Edit the existing web-app deployment so its `/exec` URL stays unchanged:

- **Execute as:** Me
- **Who has access:** Anyone

Choose **Deploy → Manage deployments → Edit**, select a new version, confirm these settings, and deploy. Opening the `/exec` URL in a private/incognito browser window must display `Agapé Voting Service is running.` without asking for a Google sign-in.

## Backend code

Keep the existing private sheet ID in the Apps Script project; do not add it to this public repository. Replace the deployed code with the version below, inserting the existing sheet ID where indicated. **The placeholder must be replaced before deployment or every submission will fail before reaching `appendRow`.**

```javascript
const SHEET_ID = 'KEEP_YOUR_EXISTING_PRIVATE_SHEET_ID_HERE';
const SHEET_NAME = 'Votes';
const CLIENT_ORIGINS = [
  'https://agape-membership-vote.vercel.app',
  'https://datainsightsbyray.github.io'
];

function doPost(e) {
  const p = e && e.parameter ? e.parameter : {};
  const submissionId = cleanSubmissionId(p.submissionId);

  try {
    const sheet = SpreadsheetApp
      .openById(SHEET_ID)
      .getSheetByName(SHEET_NAME);

    if (!sheet) {
      throw new Error('Votes sheet not found.');
    }

    const firstName = cleanText(p.firstName);
    const surname = cleanText(p.surname);
    const phone = normalizePhone(p.phone);
    const language = normalizeLanguage(p.language);
    const vote = normalizeVote(p.vote);

    if (!firstName) throw new Error('First name is required.');
    if (!surname) throw new Error('Surname is required.');
    if (!phone) throw new Error('Phone number is required.');
    if (!language) throw new Error('Invalid language.');
    if (!vote) throw new Error('Invalid vote.');

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      sheet.appendRow([
        new Date(),
        firstName,
        surname,
        phone,
        language,
        vote
      ]);
      SpreadsheetApp.flush();
    } finally {
      lock.releaseLock();
    }

    return responsePage(true, submissionId, 'Thank you',
      'Your response has been received and will be verified.');
  } catch (error) {
    return responsePage(false, submissionId, 'Submission failed', error.message);
  }
}

function doGet() {
  return HtmlService.createHtmlOutput(
    '<h2>Agapé Voting Service is running.</h2>'
  );
}

function responsePage(ok, submissionId, heading, message) {
  const payload = JSON.stringify({
    type: 'agape-vote-response',
    ok: ok,
    submissionId: submissionId
  });

  return HtmlService.createHtmlOutput(`
    <!doctype html>
    <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>${escapeHtml(heading)}</title>
      </head>
      <body>
        <h2>${escapeHtml(heading)}</h2>
        <p>${escapeHtml(message)}</p>
        <script>
          const allowedOrigins = ${JSON.stringify(CLIENT_ORIGINS)};
          allowedOrigins.forEach(function (origin) {
            window.top.postMessage(${payload}, origin);
          });
        </script>
      </body>
    </html>
  `).setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function cleanText(value) {
  if (!value) return '';
  return String(value).trim().replace(/\s+/g, ' ');
}

function cleanSubmissionId(value) {
  if (!value) return '';
  const id = String(value).trim();
  return /^[a-zA-Z0-9_-]{1,120}$/.test(id) ? id : '';
}

function normalizeVote(value) {
  if (!value) return '';
  const vote = String(value).trim().toUpperCase();
  if (vote === 'YES' || vote === 'JA') return 'YES';
  if (vote === 'NO' || vote === 'NEE') return 'NO';
  return '';
}

function normalizeLanguage(value) {
  if (!value) return '';
  const language = String(value).trim().toUpperCase();
  if (language === 'EN' || language === 'ENGLISH') return 'ENGLISH';
  if (language === 'AF' || language === 'AFRIKAANS') return 'AFRIKAANS';
  return '';
}

function normalizePhone(value) {
  if (!value) return '';
  let phone = String(value).trim().replace(/[^\d+]/g, '');
  if (phone.startsWith('+')) phone = phone.substring(1);
  if (phone.startsWith('0') && phone.length === 10) {
    phone = '27' + phone.substring(1);
  }
  return phone;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
```

The `ALLOWALL` frame mode is required because the public frontend submits into a hidden cross-origin iframe. Apps Script runs the returned page inside its own nested Google iframe, so the response uses `window.top.postMessage` to reach the voting page. It sends the acknowledgement to the approved Vercel and GitHub Pages origins and contains no vote or personal data—only the acknowledgement type, boolean result, and random per-request token. The frontend validates both the Google origin and token before accepting it.
