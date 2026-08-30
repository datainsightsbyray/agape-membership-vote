const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

class TestElement {
  constructor(id, options = {}) {
    this.id = id;
    this.dataset = options.dataset || {};
    this.value = "";
    this.textContent = "";
    this.hidden = false;
    this.disabled = false;
    this.attributes = new Map();
    this.listeners = new Map();
    this.focused = false;
  }

  addEventListener(type, handler) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(handler);
  }

  async emit(type) {
    const event = { preventDefault() {} };
    await Promise.all((this.listeners.get(type) || []).map((handler) => handler(event)));
  }

  setAttribute(name, value) {
    this.attributes.set(name, value);
  }

  removeAttribute(name) {
    this.attributes.delete(name);
  }

  toggleAttribute(name, force) {
    if (force) this.attributes.set(name, "");
    else this.attributes.delete(name);
  }

  getAttribute(name) {
    return this.attributes.get(name);
  }

  focus() {
    this.focused = true;
  }
}

function createApp(fetchImplementation) {
  const ids = [
    "language-screen", "vote-screen", "success-screen", "vote-form", "submit-button",
    "form-status", "change-language", "first-name", "surname", "phone", "vote",
    "language-badge", "form-eyebrow", "form-heading", "membership-notice", "vote-question",
    "first-name-label", "surname-label", "phone-label", "vote-label", "vote-placeholder",
    "vote-yes", "vote-no", "privacy-note", "success-eyebrow", "success-heading",
    "success-message", "first-name-error", "surname-error", "phone-error", "vote-error"
  ];
  const elements = Object.fromEntries(ids.map((id) => [id, new TestElement(id)]));
  const englishButton = new TestElement("english-button", { dataset: { language: "en" } });
  const afrikaansButton = new TestElement("afrikaans-button", { dataset: { language: "af" } });

  const document = {
    title: "",
    documentElement: { lang: "en" },
    querySelector(selector) {
      if (selector === '[data-language="en"]') return englishButton;
      if (!selector.startsWith("#")) throw new Error(`Unexpected selector: ${selector}`);
      return elements[selector.slice(1)];
    },
    querySelectorAll(selector) {
      if (selector === ".language-button") return [englishButton, afrikaansButton];
      throw new Error(`Unexpected selector: ${selector}`);
    }
  };

  const source = fs.readFileSync(path.join(__dirname, "..", "script.js"), "utf8");
  vm.runInNewContext(source, {
    document,
    fetch: fetchImplementation,
    URLSearchParams,
    AbortController,
    window: { setTimeout, clearTimeout }
  });

  return { elements, englishButton, afrikaansButton };
}

async function run() {
  let calls = [];
  let releaseRequest;
  const pendingRequest = new Promise((resolve) => { releaseRequest = resolve; });
  const app = createApp((url, options) => {
    calls.push({ url, options });
    return pendingRequest;
  });

  await app.englishButton.emit("click");
  assert.equal(app.elements["vote-screen"].hidden, false, "English form is shown");
  assert.equal(app.elements["vote-yes"].textContent, "Yes", "English labels are applied");

  await app.elements["vote-form"].emit("submit");
  assert.equal(calls.length, 0, "Missing fields block submission");
  assert.equal(app.elements["first-name"].getAttribute("aria-invalid"), "", "Missing first name is marked invalid");
  assert.equal(app.elements["surname"].getAttribute("aria-invalid"), "", "Missing surname is marked invalid");
  assert.equal(app.elements.phone.getAttribute("aria-invalid"), "", "Missing phone is marked invalid");
  assert.equal(app.elements.vote.getAttribute("aria-invalid"), "", "Placeholder vote is marked invalid");

  app.elements["first-name"].value = "  Ada  ";
  app.elements.surname.value = "  Smith ";
  app.elements.phone.value = "  082 555 0123 ";
  app.elements.vote.value = "YES";
  const firstSubmit = app.elements["vote-form"].emit("submit");
  const secondSubmit = app.elements["vote-form"].emit("submit");
  await Promise.resolve();
  assert.equal(calls.length, 1, "Double click creates only one request");
  assert.equal(app.elements["submit-button"].disabled, true, "Submit is disabled during request");
  assert.equal(calls[0].options.body.get("firstName"), "Ada", "First name is trimmed");
  assert.equal(calls[0].options.body.get("surname"), "Smith", "Surname is trimmed");
  assert.equal(calls[0].options.body.get("phone"), "082 555 0123", "Phone is trimmed");
  assert.equal(calls[0].options.body.get("language"), "ENGLISH", "English is standardized");
  assert.equal(calls[0].options.body.get("vote"), "YES", "Yes is standardized");
  releaseRequest();
  await Promise.all([firstSubmit, secondSubmit]);
  assert.equal(app.elements["success-screen"].hidden, false, "Success confirmation is shown");
  assert.match(app.elements["success-message"].textContent, /will be verified/, "Confirmation does not claim the vote was counted");

  calls = [];
  const afApp = createApp(async (url, options) => { calls.push({ url, options }); });
  await afApp.englishButton.emit("click");
  afApp.elements["first-name"].value = "Piet";
  afApp.elements.surname.value = "Botha";
  afApp.elements.phone.value = "0712345678";
  await afApp.elements["change-language"].emit("click");
  await afApp.afrikaansButton.emit("click");
  assert.equal(afApp.elements["first-name"].value, "Piet", "Language switch retains entered data");
  assert.equal(afApp.elements["vote-yes"].textContent, "Ja", "Afrikaans Yes label is applied");
  assert.equal(afApp.elements["vote-no"].textContent, "Nee", "Afrikaans No label is applied");
  afApp.elements.vote.value = "NO";
  await afApp.elements["vote-form"].emit("submit");
  assert.equal(calls[0].options.body.get("language"), "AFRIKAANS", "Afrikaans is standardized");
  assert.equal(calls[0].options.body.get("vote"), "NO", "Nee is standardized to NO");

  const failureApp = createApp(async () => { throw new Error("offline"); });
  await failureApp.afrikaansButton.emit("click");
  failureApp.elements["first-name"].value = "Sara";
  failureApp.elements.surname.value = "Visser";
  failureApp.elements.phone.value = "0600000000";
  failureApp.elements.vote.value = "YES";
  await failureApp.elements["vote-form"].emit("submit");
  assert.equal(failureApp.elements["form-status"].hidden, false, "Failure message is shown");
  assert.equal(failureApp.elements["first-name"].value, "Sara", "Failed submission retains entered data");
  assert.equal(failureApp.elements["vote-screen"].hidden, false, "Form stays visible after failure");

  console.log("All interaction tests passed.");
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
