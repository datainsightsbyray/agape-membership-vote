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
    lockReleases: 0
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
  assert.match(successOutput.content, /agape-vote-response/);
  assert.match(successOutput.content, /"ok":true/);
  assert.match(successOutput.content, /"submissionId":"test_success_123"/);
  assert.match(successOutput.content, /window\.top\.postMessage/);
  assert.match(successOutput.content, /https:\/\/agape-membership-vote\.vercel\.app/);
  assert.match(successOutput.content, /https:\/\/datainsightsbyray\.github\.io/);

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
  assert.match(rejectedOutput.content, /"ok":false/);
  assert.match(rejectedOutput.content, /"submissionId":"test_failure_123"/);
  assert.equal(rejectedOutput.frameMode, "ALLOWALL");

  const healthBackend = createBackend();
  assert.match(healthBackend.context.doGet().content, /Voting Service is running/);

  console.log("All Apps Script contract tests passed.");
}

run();
