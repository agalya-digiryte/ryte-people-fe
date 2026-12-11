const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");

let now = 0, revision = 0, interval, visibility, change, cleanup;
class Clock extends Date { static now() { return now; } }
const react = {
  useState: value => [value, update => { revision = update(revision); }],
  useRef: value => ({ current: value }),
  useEffect: callback => { cleanup = callback(); },
};
const document = {
  hidden: false,
  addEventListener: (_, callback) => { visibility = callback; },
  removeEventListener: () => { visibility = undefined; },
};
const window = {
  setInterval: callback => { interval = callback; return 1; },
  clearInterval: () => { interval = undefined; },
  addEventListener: (_, callback) => { change = callback; },
  removeEventListener: () => { change = undefined; },
};
const code = ts.transpileModule(fs.readFileSync("src/lib/use-visible-refresh.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const context = { exports: {}, require: () => react, Date: Clock, document, window };
vm.runInNewContext(code, context);
context.exports.useVisibleRefresh(true, "/leave,/settings");
now = 59_000; interval(); assert.equal(revision, 0);
now = 60_000; interval(); assert.equal(revision, 1);
document.hidden = true; now = 120_000; interval(); assert.equal(revision, 1);
document.hidden = false; visibility(); assert.equal(revision, 2);
change({ detail: "/user/profile" }); assert.equal(revision, 2);
change({ detail: "/leave/requests" }); assert.equal(revision, 3);
cleanup(); assert.equal(interval, undefined); assert.equal(visibility, undefined); assert.equal(change, undefined);
console.log("Visible refresh timing, background pause, resume and cleanup passed.");
