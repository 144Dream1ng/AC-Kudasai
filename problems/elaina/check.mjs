import { enqueue } from "../../judge.mjs";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const read = name => readFileSync(new URL(name, import.meta.url), "utf8").trim().replaceAll("\r\n", "\n");
const pair = name => ["in","out"].map(ext => read("tests/" + name + "." + ext));
const ac = JSON.parse(read("ac-tests.json"));
assert.deepEqual(ac, ["sample1","hidden1","hidden2","hidden3","hidden4"].map(pair));
const tests = [...ac, pair("sample2"), pair("sample3")];
const results = await enqueue({id:"elaina", tests, code:read("solution.py"), signal:new AbortController().signal, notify:()=>{}});
for (const r of results) console.log(r.kind, r.ms, r.error?.slice(0,200));
process.exit(results.every(r=>r.pass) ? 0 : 1);
