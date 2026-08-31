const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const guide = fs.readFileSync(path.join(__dirname, "..", "APPS_SCRIPT.md"), "utf8");
const sourceMatch = guide.match(/```javascript\r?\n([\s\S]*?)\r?\n```/);
assert.ok(sourceMatch, "Apps Script code block exists");

function createBackend() {
  const state = {
    openedSheetId: null,
    requestedSheetName: null,
    rows: [],
    flushes: 0,
    lockWaits: 0,
    lockReleases: 0,
    receipts: new Map()
  };

  const sheet = {
    appendRow(row) {
      state.rows.push(row);
    }
  };

  const context = {
    SpreadsheetApp: {
      openById(sheetId) {
        state.openedSheetId = sheetId;
        return {
          getSheetByName(sheetName) {
            state.requestedSheetName = sheetName;
            return sheet;
          }
        };
      },
      flush() {
        state.flushes += 1;
      }
    },
    LockService: {
      getScriptLock() {
        return {
          waitLock(timeout) {
            assert.equal(timeout, 10000);
            state.lockWaits += 1;
          },
          releaseLock() {
            state.lockReleases += 1;
          }
        };
      }
    },
    CacheService: {
      getScriptCache() {
        return {
          put(key, value, ttl) {
            assert.equal(ttl, 120);
            state.receipts.set(key, value);
          },
          get(key) {
            return state.receipts.get(key) || null;
          }
        };
      }
    },
    ContentService: {
      MimeType: { JAVASCRIPT: "JAVASCRIPT" },
      createTextOutput(content) {
        return {
          content,
          mimeType: null,
          setMimeType(mimeType) {
            this.mimeType = mimeType;
            return this;
          }
        };
      }
    },
    HtmlService: {
      XFrameOptionsMode: { ALLOWALL: "ALLOWALL" },
      createHtmlOutput(content) {
        return {
          content,
          frameMode: null,
          setXFrameOptionsMode(mode) {
            this.frameMode = mode;
            return this;
          }
        };
      }
    }
  };

  vm.createContext(context);
  vm.runInContext(sourceMatch[1], context);
  return { context, state };
}

function run() {
  const successBackend = createBackend();
  const successOutput = successBackend.context.doPost({
    parameter: {
      firstName: "  Ada   Maria ",
      surname: "  Smith ",
      phone: " 082 123 4567 ",
      language: "en",
      vote: "ja",
      submissionId: "test_success_123"
    }
  });

  assert.equal(successBackend.state.requestedSheetName, "Votes");
  assert.equal(successBackend.state.rows.length, 1, "A valid vote appends one row");
  const row = successBackend.state.rows[0];
  assert.equal(typeof row[0].getTime, "function", "First column is a timestamp");
  assert.deepEqual(
    Array.from(row.slice(1)),
    ["Ada Maria", "Smith", "27821234567", "ENGLISH", "YES"],
    "The remaining columns are normalized in sheet order"
  );
  assert.equal(successBackend.state.flushes, 1, "The sheet is flushed after append");
  assert.equal(successBackend.state.lockWaits, 1, "Concurrent writes acquire the script lock");
  assert.equal(successBackend.state.lockReleases, 1, "The script lock is released");
  assert.equal(successOutput.frameMode, "ALLOWALL", "The response can load in the submission iframe");
  assert.equal(
    successBackend.state.receipts.get("vote_receipt_test_success_123"),
    "SAVED",
    "A saved vote creates a short-lived receipt"
  );
  const savedReceipt = successBackend.context.doGet({
    parameter: {
      action: "status",
      submissionId: "test_success_123",
      callback: "__agapeVoteReceipt_test_success_123"
    }
  });
  assert.equal(savedReceipt.mimeType, "JAVASCRIPT");
  assert.match(savedReceipt.content, /__agapeVoteReceipt_test_success_123/);
  assert.match(savedReceipt.content, /"status":"SAVED"/);

  const rejectedBackend = createBackend();
  const rejectedOutput = rejectedBackend.context.doPost({
    parameter: {
      firstName: "Ada",
      surname: "Smith",
      phone: "0821234567",
      language: "ENGLISH",
      vote: "MAYBE",
      submissionId: "test_failure_123"
    }
  });

  assert.equal(rejectedBackend.state.rows.length, 0, "An invalid vote writes no row");
  assert.equal(rejectedBackend.state.flushes, 0, "An invalid vote does not flush");
  assert.equal(rejectedOutput.frameMode, "ALLOWALL");
  assert.equal(
    rejectedBackend.state.receipts.get("vote_receipt_test_failure_123"),
    "ERROR",
    "A rejected vote creates an error receipt"
  );
  const rejectedReceipt = rejectedBackend.context.doGet({
    parameter: {
      action: "status",
      submissionId: "test_failure_123",
      callback: "__agapeVoteReceipt_test_failure_123"
    }
  });
  assert.match(rejectedReceipt.content, /"status":"ERROR"/);

  const healthBackend = createBackend();
  assert.match(healthBackend.context.doGet({ parameter: {} }).content, /Voting Service is running/);

  console.log("All Apps Script contract tests passed.");
}

run();
