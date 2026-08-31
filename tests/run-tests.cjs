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
    this.checked = false;
    this.attributes = new Map();
    this.listeners = new Map();
    this.focused = false;
    this.children = [];
    this.parentNode = null;
    this.contentDocument = options.contentDocument;
    this.contentWindow = options.contentWindow;
    this.tagName = options.tagName;
    this.onSubmit = options.onSubmit;
  }

  addEventListener(type, handler, options = {}) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push({ handler, once: Boolean(options.once) });
  }

  removeEventListener(type, handler) {
    const listeners = this.listeners.get(type) || [];
    this.listeners.set(type, listeners.filter((listener) => listener.handler !== handler));
  }

  async emit(type) {
    const event = { preventDefault() {} };
    const listeners = [...(this.listeners.get(type) || [])];
    listeners.forEach((listener) => {
      if (listener.once) this.removeEventListener(type, listener.handler);
    });
    await Promise.all(listeners.map((listener) => listener.handler(event)));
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

  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }

  remove() {
    if (!this.parentNode) return;
    this.parentNode.children = this.parentNode.children.filter((child) => child !== this);
    this.parentNode = null;
  }

  submit() {
    this.onSubmit?.(this);
  }
}

function createApp(transportBehavior = () => {}, receiptBehavior = () => {}) {
  const ids = [
    "language-screen", "vote-screen", "success-screen", "vote-form", "submit-button",
    "form-status", "change-language", "first-name", "surname", "phone", "vote-group",
    "language-badge", "form-eyebrow", "form-heading", "membership-notice", "vote-question",
    "first-name-label", "surname-label", "phone-label", "vote-label",
    "vote-yes", "vote-no", "vote-yes-text", "vote-no-text", "privacy-note", "success-eyebrow", "success-heading",
    "success-message", "first-name-error", "surname-error", "phone-error", "vote-error"
  ];
  const elements = Object.fromEntries(ids.map((id) => [id, new TestElement(id)]));
  elements["vote-yes"].value = "YES";
  elements["vote-no"].value = "NO";
  const englishButton = new TestElement("english-button", { dataset: { language: "en" } });
  const afrikaansButton = new TestElement("afrikaans-button", { dataset: { language: "af" } });
  const body = new TestElement("body", { tagName: "BODY" });
  const windowListeners = new Map();
  const windowObject = {
    setTimeout,
    clearTimeout,
    addEventListener(type, handler) {
      if (!windowListeners.has(type)) windowListeners.set(type, []);
      windowListeners.get(type).push(handler);
    },
    removeEventListener(type, handler) {
      const listeners = windowListeners.get(type) || [];
      windowListeners.set(type, listeners.filter((listener) => listener !== handler));
    },
    async emit(type, event) {
      await Promise.all(
        [...(windowListeners.get(type) || [])].map((listener) => listener(event))
      );
    }
  };
  const appendToBody = body.appendChild.bind(body);
  body.appendChild = (child) => {
    appendToBody(child);
    if (child.tagName === "SCRIPT") {
      receiptBehavior({ script: child, window: windowObject });
    }
    return child;
  };

  function createElement(tagName) {
    const normalizedTag = tagName.toUpperCase();
    if (normalizedTag === "IFRAME") {
      return new TestElement("dynamic-frame", {
        tagName: normalizedTag,
        contentDocument: { readyState: "complete" },
        contentWindow: {}
      });
    }
    if (normalizedTag === "FORM") {
      return new TestElement("dynamic-form", {
        tagName: normalizedTag,
        onSubmit(transportForm) {
          const frame = body.children.find(
            (child) => child.tagName === "IFRAME" && child.name === transportForm.target
          );
          transportBehavior({ form: transportForm, frame, window: windowObject });
        }
      });
    }
    if (normalizedTag === "SCRIPT") {
      return new TestElement("dynamic-script", { tagName: normalizedTag });
    }
    return new TestElement("dynamic-input", { tagName: normalizedTag });
  }

  const document = {
    title: "",
    documentElement: { lang: "en" },
    body,
    createElement,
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
    URLSearchParams,
    URL,
    window: windowObject
  });

  return { elements, englishButton, afrikaansButton, body, window: windowObject };
}

function submittedFields(form) {
  return Object.fromEntries(form.children.map((input) => [input.name, input.value]));
}

function submissionId(form) {
  return new URL(form.action).searchParams.get("submissionId");
}

function receiptRequest(script) {
  const url = new URL(script.src);
  return {
    callback: url.searchParams.get("callback"),
    submissionId: url.searchParams.get("submissionId")
  };
}

async function run() {
  let calls = [];
  let releaseResponse;
  const app = createApp(({ form, frame }) => {
    calls.push({ form, frame, fields: submittedFields(form) });
  }, ({ script, window }) => {
    const request = receiptRequest(script);
    releaseResponse = () =>
      window[request.callback]({
        submissionId: request.submissionId,
        status: "SAVED"
      });
  });

  await app.englishButton.emit("click");
  assert.equal(app.elements["vote-screen"].hidden, false, "English form is shown");
  assert.equal(app.elements["vote-yes-text"].textContent, "Yes", "English labels are applied");

  await app.elements["vote-form"].emit("submit");
  assert.equal(calls.length, 0, "Missing fields block submission");
  assert.equal(app.elements["first-name"].getAttribute("aria-invalid"), "", "Missing first name is marked invalid");
  assert.equal(app.elements["surname"].getAttribute("aria-invalid"), "", "Missing surname is marked invalid");
  assert.equal(app.elements.phone.getAttribute("aria-invalid"), "", "Missing phone is marked invalid");
  assert.equal(app.elements["vote-group"].getAttribute("aria-invalid"), "", "Missing vote is marked invalid");

  app.elements["first-name"].value = "  Ada  ";
  app.elements.surname.value = "  Smith ";
  app.elements.phone.value = "  082 555 0123 ";
  app.elements["vote-yes"].checked = true;
  const firstSubmit = app.elements["vote-form"].emit("submit");
  const secondSubmit = app.elements["vote-form"].emit("submit");
  await Promise.resolve();
  assert.equal(calls.length, 1, "Double click creates only one request");
  assert.equal(app.elements["submit-button"].disabled, true, "Submit is disabled during request");
  assert.equal(app.elements["success-screen"].hidden, true, "Success waits for the backend response navigation");
  assert.equal(calls[0].form.method, "POST", "Submission uses POST");
  assert.equal(calls[0].form.enctype, "application/x-www-form-urlencoded", "Submission remains URL encoded");
  assert.match(calls[0].form.action, /script\.google\.com\/macros\/s\/AKfycbwRcY4YDX5VADHBJ3RL4VdDrfU4UY_zEX7Lhi_D2b3c2I4a6RFegDDw7u-Zpqyh_EDASQ\/exec\?submissionId=/, "Exact Apps Script endpoint is used with a response token");
  assert.equal(calls[0].fields.firstName, "Ada", "First name is trimmed");
  assert.equal(calls[0].fields.surname, "Smith", "Surname is trimmed");
  assert.equal(calls[0].fields.phone, "082 555 0123", "Phone is trimmed");
  assert.equal(calls[0].fields.language, "ENGLISH", "English is standardized");
  assert.equal(calls[0].fields.vote, "YES", "Yes is standardized");
  assert.deepEqual(Object.keys(calls[0].fields), ["firstName", "surname", "phone", "language", "vote"], "Field names are unchanged");
  await calls[0].frame.emit("load");
  await Promise.resolve();
  assert.equal(app.elements["success-screen"].hidden, true, "Iframe load alone is not accepted as success");
  const activeReceiptScript = app.body.children.find((child) => child.tagName === "SCRIPT");
  const activeReceiptRequest = receiptRequest(activeReceiptScript);
  app.window[activeReceiptRequest.callback]({
    submissionId: "wrong-token",
    status: "SAVED"
  });
  assert.equal(app.elements["success-screen"].hidden, true, "Wrong-token receipt is ignored");
  await releaseResponse();
  await Promise.all([firstSubmit, secondSubmit]);
  assert.equal(app.elements["success-screen"].hidden, false, "Success confirmation is shown");
  assert.match(app.elements["success-message"].textContent, /will be verified/, "Confirmation does not claim the vote was counted");
  assert.equal(app.body.children.length, 0, "Temporary submission elements are removed");

  calls = [];
  const afApp = createApp(({ form }) => {
    calls.push({ form, fields: submittedFields(form) });
  }, ({ script, window }) => {
    const request = receiptRequest(script);
    window[request.callback]({
      submissionId: request.submissionId,
      status: "SAVED"
    });
  });
  await afApp.englishButton.emit("click");
  afApp.elements["first-name"].value = "Piet";
  afApp.elements.surname.value = "Botha";
  afApp.elements.phone.value = "0712345678";
  await afApp.elements["change-language"].emit("click");
  await afApp.afrikaansButton.emit("click");
  assert.equal(afApp.elements["first-name"].value, "Piet", "Language switch retains entered data");
  assert.equal(afApp.elements["vote-yes-text"].textContent, "Ja", "Afrikaans Yes label is applied");
  assert.equal(afApp.elements["vote-no-text"].textContent, "Nee", "Afrikaans No label is applied");
  afApp.elements["vote-no"].checked = true;
  await afApp.elements["vote-form"].emit("submit");
  assert.equal(calls[0].fields.language, "AFRIKAANS", "Afrikaans is standardized");
  assert.equal(calls[0].fields.vote, "NO", "Nee is standardized to NO");

  const failureApp = createApp(() => {}, ({ script, window }) => {
    const request = receiptRequest(script);
    window[request.callback]({
      submissionId: request.submissionId,
      status: "ERROR"
    });
  });
  await failureApp.afrikaansButton.emit("click");
  failureApp.elements["first-name"].value = "Sara";
  failureApp.elements.surname.value = "Visser";
  failureApp.elements.phone.value = "0600000000";
  failureApp.elements["vote-yes"].checked = true;
  await failureApp.elements["vote-form"].emit("submit");
  assert.equal(failureApp.elements["form-status"].hidden, false, "Failure message is shown");
  assert.equal(failureApp.elements["first-name"].value, "Sara", "Failed submission retains entered data");
  assert.equal(failureApp.elements["vote-screen"].hidden, false, "Form stays visible after failure");
  assert.equal(failureApp.elements["success-screen"].hidden, true, "Backend rejection never shows success");

  const source = fs.readFileSync(path.join(__dirname, "..", "script.js"), "utf8");
  assert.doesNotMatch(source, /mode:\s*["']no-cors["']/, "Opaque no-cors fetch is not used");
  assert.match(source, /action:\s*"status"/, "Explicit backend receipt polling is required");

  console.log("All interaction tests passed.");
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
