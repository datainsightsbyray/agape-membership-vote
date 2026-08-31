"use strict";

const APPS_SCRIPT_ENDPOINT =
  "https://script.google.com/macros/s/AKfycbwRcY4YDX5VADHBJ3RL4VdDrfU4UY_zEX7Lhi_D2b3c2I4a6RFegDDw7u-Zpqyh_EDASQ/exec";
const SUBMISSION_TIMEOUT_MS = 30000;
const STATUS_POLL_INTERVAL_MS = 750;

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
  phone: document.querySelector("#phone")
};
const voteGroup = document.querySelector("#vote-group");
const voteInputs = [
  document.querySelector("#vote-yes"),
  document.querySelector("#vote-no")
];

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
  setText("#vote-yes-text", copy.yes);
  setText("#vote-no-text", copy.no);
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
  voteGroup.removeAttribute("aria-invalid");
  document.querySelector("#vote-error").textContent = "";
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
    const message = value ? "" : copy.required;

    field.toggleAttribute("aria-invalid", Boolean(message));
    errorElement.textContent = message;
    if (message && !firstInvalidField) firstInvalidField = field;
  });

  const selectedVote = voteInputs.find((input) => input.checked);
  voteGroup.toggleAttribute("aria-invalid", !selectedVote);
  document.querySelector("#vote-error").textContent = selectedVote
    ? ""
    : copy.voteRequired;
  if (!selectedVote && !firstInvalidField) firstInvalidField = voteInputs[0];

  firstInvalidField?.focus();
  return !firstInvalidField;
}

function normalizedPayload() {
  const selectedVote = voteInputs.find((input) => input.checked);
  return new URLSearchParams({
    firstName: fields.firstName.value.trim(),
    surname: fields.surname.value.trim(),
    phone: fields.phone.value.trim(),
    language: currentLanguage === "af" ? "AFRIKAANS" : "ENGLISH",
    vote: selectedVote.value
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

function waitForAppsScriptReceipt(submissionId, frame) {
  return new Promise((resolve, reject) => {
    const callbackName = `__agapeVoteReceipt_${submissionId}`;
    let activeScript = null;
    let pollTimer = null;
    let settled = false;

    const cleanupScript = () => {
      activeScript?.remove();
      activeScript = null;
    };

    const finish = (outcome) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      window.clearTimeout(pollTimer);
      frame.removeEventListener("error", onFrameError);
      cleanupScript();
      delete window[callbackName];
      outcome();
    };

    const schedulePoll = () => {
      if (settled) return;
      pollTimer = window.setTimeout(poll, STATUS_POLL_INTERVAL_MS);
    };

    const onFrameError = () =>
      finish(() => reject(new Error("Google Apps Script did not accept the request.")));

    window[callbackName] = (receipt) => {
      cleanupScript();

      if (receipt?.submissionId !== submissionId) {
        schedulePoll();
        return;
      }

      if (receipt.status === "SAVED") {
        finish(resolve);
      } else if (receipt.status === "ERROR") {
        finish(() => reject(new Error("Google Apps Script rejected the submission.")));
      } else {
        schedulePoll();
      }
    };

    function poll() {
      cleanupScript();
      activeScript = document.createElement("script");
      const query = new URLSearchParams({
        action: "status",
        submissionId,
        callback: callbackName,
        cacheBust: `${Date.now()}_${Math.random().toString(36).slice(2)}`
      });
      activeScript.src = `${APPS_SCRIPT_ENDPOINT}?${query.toString()}`;
      activeScript.async = true;
      activeScript.onerror = schedulePoll;
      document.body.appendChild(activeScript);
    }

    const timeoutId = window.setTimeout(
      () => finish(() => reject(new Error("Google Apps Script receipt timed out."))),
      SUBMISSION_TIMEOUT_MS
    );

    frame.addEventListener("error", onFrameError);
    poll();
  });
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
    const receiptPromise = waitForAppsScriptReceipt(submissionId, frame);
    transportForm.submit();
    await receiptPromise;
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

voteInputs.forEach((input) => {
  input.addEventListener("change", () => {
    voteGroup.removeAttribute("aria-invalid");
    document.querySelector("#vote-error").textContent = "";
  });
});
