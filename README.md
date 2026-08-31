# Agapé Membership Vote

A simple bilingual voting form for registered Agapé members to respond to the Governing Elders' decision concerning the sale of the Seavale property.

The site is intentionally limited to collecting a response. It does not verify membership, detect duplicate votes, show results, or contain the church membership database.

## How it works

1. A visitor chooses English or Afrikaans.
2. The entire voting interface is shown in the selected language.
3. The visitor enters their first name, surname, phone number, and selects Yes/No (Ja/Nee).
4. A native HTML form sends a URL-encoded `POST` request to the Google Apps Script web app in a temporary hidden response frame.
5. After appending and flushing the row, Apps Script creates a short-lived receipt for the submission. The visitor sees the success screen only after the frontend reads a `SAVED` receipt. A rejection or timeout keeps the entered information visible for review.

Visitors can change language before submitting. Information already entered remains in the form when the language changes.

## Submission endpoint

Submissions are sent to:

```text
https://script.google.com/macros/s/AKfycbwRcY4YDX5VADHBJ3RL4VdDrfU4UY_zEX7Lhi_D2b3c2I4a6RFegDDw7u-Zpqyh_EDASQ/exec
```

The request uses `application/x-www-form-urlencoded` data so the Apps Script `doPost` handler can read the values through `e.parameter`. The submission uses native form navigation, while a validated read-only JSONP status request checks the short-lived backend receipt. An iframe load by itself is not treated as success because a Google sign-in or Apps Script error page can also load.

The Apps Script must use the acknowledgement response and public deployment settings documented in [APPS_SCRIPT.md](APPS_SCRIPT.md). Until that deployment is active, the website intentionally refuses to show a success confirmation.

| Field | Submitted value |
| --- | --- |
| `firstName` | Trimmed first name |
| `surname` | Trimmed surname |
| `phone` | Trimmed phone number |
| `language` | `ENGLISH` or `AFRIKAANS` |
| `vote` | `YES` or `NO` |

The visible Afrikaans choices `Ja` and `Nee` are always standardized to `YES` and `NO` before submission.

## Run and test locally

Because the project is plain HTML, CSS, and JavaScript, no build step is needed. Start any local static server in this directory. For example:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000`.

Test both languages, both vote choices, every required-field validation state, language switching, narrow/mobile screen sizes, network failure, and the success screen. For a live submission test, remember that it creates a row in the connected Google Sheet.

The dependency-free interaction checks can be run with:

```bash
node tests/run-tests.cjs
node tests/apps-script-contract-tests.cjs
```

## GitHub Pages

1. Open the repository's **Settings**.
2. Select **Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Select the `main` branch and `/ (root)` folder, then save.

The site uses only relative file paths and works directly from the repository root.

## Privacy and membership verification

Membership validation and duplicate checking happen separately by comparing the exported response sheet with the private Agapé membership register.

**Never commit the membership register, AGP Person IDs, exports containing member information, or submitted voting data to this repository.** This public project must contain only the form and its submission endpoint.
