"use strict";

const APPS_SCRIPT_ENDPOINT =
  "https://script.google.com/macros/s/AKfycbwRcY4YDX5VADHBJ3RL4VdDrfU4UY_zEX7Lhi_D2b3c2I4a6RFegDDw7u-Zpqyh_EDASQ/exec";
const SUBMISSION_TIMEOUT_MS = 30000;

const COPY = {
  en: {
    documentTitle: "Agapé Membership Vote",
    languageName: "English",
    changeLanguage: "Change language",
    eyebrow: "Official membership response",
    heading: "Membership Vote",
    notice:
      "This vote is intended for registered Agapé members only. Responses will be verified against the official membership register before being included in the final result.",
    question:
      "Do you agree with the Governing Elders' decision to sell the property at Seavale?",
    firstName: "First Name",
    surname: "Surname",
    phone: "Phone Number",
    vote: "Vote",
    placeholder: "Select an option",
    yes: "Yes",
    no: "No",
    submit: "Submit response",
    submitting: "Submitting…",
    privacy: "Your response will be securely sent for later membership verification.",
    required: "This field is required.",
    voteRequired: "Please select Yes or No.",
    error:
      "We could not confirm that your response was received. Please check your connection before trying again. Your information has not been cleared.",
    successEyebrow: "Response received",
    successHeading: "Thank you",
    success:
      "Thank you. Your response has been received and will be verified against the Agapé membership register."
  },
  af: {
    documentTitle: "Agapé Lidmaatstem",
    languageName: "Afrikaans",
    changeLanguage: "Verander taal",
    eyebrow: "Amptelike lidmaatantwoord",
    heading: "Lidmaatstem",
    notice:
      "Hierdie stemming is slegs vir geregistreerde Agapé-lidmate bedoel. Antwoorde sal teen die amptelike lidmaatregister geverifieer word voordat dit by die finale uitslag ingesluit word.",
    question:
      "Stem jy saam met die Regerende Ouderlinge se besluit dat die eiendom by Seavale verkoop word?",
    firstName: "Naam",
    surname: "Van",
    phone: "Selfoonnommer",
    vote: "Stem",
    placeholder: "Kies 'n opsie",
    yes: "Ja",
    no: "Nee",
    submit: "Dien antwoord in",
    submitting: "Dien tans in…",
    privacy: "Jou antwoord sal veilig gestuur word vir latere lidmaatverifikasie.",
    required: "Hierdie veld word vereis.",
    voteRequired: "Kies asseblief Ja of Nee.",
    error:
      "Ons kon nie bevestig dat jou antwoord ontvang is nie. Gaan jou verbinding na voordat jy weer probeer. Jou inligting is nie uitgevee nie.",
    successEyebrow: "Antwoord ontvang",
    successHeading: "Dankie",
    success:
      "Dankie. Jou antwoord is ontvang en sal teen die Agapé lidmaatregister geverifieer word."
  }
};

const languageScreen = document.querySelector("#language-screen");
const voteScreen = document.querySelector("#vote-screen");
const successScreen = document.querySelector("#success-screen");
const form = document.querySelector("#vote-form");
const submitButton = document.querySelector("#submit-button");
const formStatus = document.querySelector("#form-status");
const changeLanguageButton = document.querySelector("#change-language");

const fields = {
  firstName: document.querySelector("#first-name"),
  surname: document.querySelector("#surname"),
  phone: document.querySelector("#phone"),
  vote: document.querySelector("#vote")
};

let currentLanguage = null;
let isSubmitting = false;

function setText(selector, value) {
  document.querySelector(selector).textContent = value;
}

function applyLanguage(language) {
  currentLanguage = language;
  const copy = COPY[language];

  document.documentElement.lang = language;
  document.title = copy.documentTitle;
  setText("#language-badge", copy.languageName);
  setText("#change-language", copy.changeLanguage);
  setText("#form-eyebrow", copy.eyebrow);
  setText("#form-heading", copy.heading);
  setText("#membership-notice", copy.notice);
  setText("#vote-question", copy.question);
  setText("#first-name-label", copy.firstName);
  setText("#surname-label", copy.surname);
  setText("#phone-label", copy.phone);
  setText("#vote-label", copy.vote);
  setText("#vote-placeholder", copy.placeholder);
  setText("#vote-yes", copy.yes);
  setText("#vote-no", copy.no);
  setText("#submit-button", copy.submit);
  setText("#privacy-note", copy.privacy);
  setText("#success-eyebrow", copy.successEyebrow);
  setText("#success-heading", copy.successHeading);
  setText("#success-message", copy.success);

  clearErrors();
  languageScreen.hidden = true;
  successScreen.hidden = true;
  voteScreen.hidden = false;
  document.querySelector("#form-heading").focus?.();
}

function showLanguageScreen() {
  voteScreen.hidden = true;
  successScreen.hidden = true;
  languageScreen.hidden = false;
  currentLanguage = null;
  document.documentElement.lang = "en";
  document.title = "Agapé Membership Vote";
  document.querySelector('[data-language="en"]').focus();
}

function clearErrors() {
  formStatus.hidden = true;
  formStatus.textContent = "";

  Object.entries(fields).forEach(([name, field]) => {
    field.removeAttribute("aria-invalid");
    document.querySelector(`#${toKebabCase(name)}-error`).textContent = "";
  });
}

function toKebabCase(value) {
  return value.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

function validateForm() {
  const copy = COPY[currentLanguage];
  let firstInvalidField = null;

  Object.entries(fields).forEach(([name, field]) => {
    const value = field.value.trim();
    const errorElement = document.querySelector(`#${toKebabCase(name)}-error`);
    const message = value ? "" : name === "vote" ? copy.voteRequired : copy.required;

    field.toggleAttribute("aria-invalid", Boolean(message));
    errorElement.textContent = message;
    if (message && !firstInvalidField) firstInvalidField = field;
  });

  firstInvalidField?.focus();
  return !firstInvalidField;
}

function normalizedPayload() {
  return new URLSearchParams({
    firstName: fields.firstName.value.trim(),
    surname: fields.surname.value.trim(),
    phone: fields.phone.value.trim(),
    language: currentLanguage === "af" ? "AFRIKAANS" : "ENGLISH",
    vote: fields.vote.value === "YES" ? "YES" : "NO"
  });
}

function createSubmissionFrame(name) {
  const frame = document.createElement("iframe");
  frame.name = name;
  frame.title = "Vote submission response";
  frame.hidden = true;
  frame.src = "about:blank";
  document.body.appendChild(frame);
  return frame;
}

function waitForFrameReady(frame) {
  try {
    if (frame.contentDocument?.readyState === "complete") return Promise.resolve();
  } catch (error) {
    // A newly created about:blank frame should be same-origin. If a browser
    // handles it differently, waiting for its load event is still safe.
  }

  return new Promise((resolve, reject) => {
    const finish = (outcome) => {
      window.clearTimeout(timeoutId);
      frame.removeEventListener("load", onLoad);
      frame.removeEventListener("error", onError);
      outcome();
    };
    const onLoad = () => finish(resolve);
    const onError = () =>
      finish(() => reject(new Error("Submission frame could not initialize.")));
    const timeoutId = window.setTimeout(
      () => finish(() => reject(new Error("Submission frame did not initialize."))),
      3000
    );

    frame.addEventListener("load", onLoad);
    frame.addEventListener("error", onError);
  });
}

function createTransportForm(payload, targetName, submissionId) {
  const transportForm = document.createElement("form");
  transportForm.method = "POST";
  transportForm.action = `${APPS_SCRIPT_ENDPOINT}?submissionId=${encodeURIComponent(
    submissionId
  )}`;
  transportForm.target = targetName;
  transportForm.enctype = "application/x-www-form-urlencoded";
  transportForm.acceptCharset = "UTF-8";
  transportForm.hidden = true;

  payload.forEach((value, name) => {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = name;
    input.value = value;
    transportForm.appendChild(input);
  });

  document.body.appendChild(transportForm);
  return transportForm;
}

function isTrustedAppsScriptOrigin(origin) {
  try {
    const url = new URL(origin);
    return (
      url.protocol === "https:" &&
      (url.hostname === "script.google.com" ||
        url.hostname === "script.googleusercontent.com" ||
        url.hostname.endsWith(".googleusercontent.com"))
    );
  } catch (error) {
    return false;
  }
}

async function submitToAppsScript(payload) {
  const submissionId = `${Date.now()}_${Math.random().toString(36).slice(2)}_${Math.random()
    .toString(36)
    .slice(2)}`;
  const targetName = `agape_submission_${submissionId}`;
  const frame = createSubmissionFrame(targetName);
  let transportForm;

  try {
    await waitForFrameReady(frame);
    transportForm = createTransportForm(payload, targetName, submissionId);

    await new Promise((resolve, reject) => {
      let settled = false;

      const finish = (outcome) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeoutId);
        frame.removeEventListener("error", onError);
        window.removeEventListener("message", onMessage);
        outcome();
      };
      const onError = () =>
        finish(() => reject(new Error("Google Apps Script did not load a response.")));
      const onMessage = (event) => {
        if (!isTrustedAppsScriptOrigin(event.origin)) return;
        if (event.data?.type !== "agape-vote-response") return;
        if (event.data.submissionId !== submissionId) return;

        if (event.data.ok === true) {
          finish(resolve);
        } else {
          finish(() => reject(new Error("Google Apps Script rejected the submission.")));
        }
      };
      const timeoutId = window.setTimeout(
        () =>
          finish(() =>
            reject(new Error("Google Apps Script acknowledgement timed out."))
          ),
        SUBMISSION_TIMEOUT_MS
      );

      frame.addEventListener("error", onError);
      window.addEventListener("message", onMessage);

      // The response page must explicitly acknowledge success with postMessage.
      // An iframe load alone is not proof that appendRow completed; Google sign-in
      // and Apps Script error pages can also load successfully.
      transportForm.submit();
    });
  } finally {
    transportForm?.remove();
    frame.remove();
  }
}

async function submitVote(event) {
  event.preventDefault();
  if (isSubmitting || !currentLanguage) return;

  clearErrors();
  if (!validateForm()) return;

  isSubmitting = true;
  submitButton.disabled = true;
  submitButton.textContent = COPY[currentLanguage].submitting;

  try {
    await submitToAppsScript(normalizedPayload());

    voteScreen.hidden = true;
    successScreen.hidden = false;
    successScreen.setAttribute("tabindex", "-1");
    successScreen.focus();
  } catch (error) {
    formStatus.textContent = COPY[currentLanguage].error;
    formStatus.hidden = false;
    formStatus.focus?.();
  } finally {
    isSubmitting = false;
    submitButton.disabled = false;
    submitButton.textContent = COPY[currentLanguage].submit;
  }
}

document.querySelectorAll(".language-button").forEach((button) => {
  button.addEventListener("click", () => applyLanguage(button.dataset.language));
});

changeLanguageButton.addEventListener("click", showLanguageScreen);
form.addEventListener("submit", submitVote);

Object.entries(fields).forEach(([name, field]) => {
  field.addEventListener("input", () => {
    field.removeAttribute("aria-invalid");
    document.querySelector(`#${toKebabCase(name)}-error`).textContent = "";
  });
});
