import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const source = process.cwd();
if (process.env.AC_TEST_APP) process.chdir(process.env.AC_TEST_APP);
const load = file => import(pathToFileURL(resolve(file)).href);
const { stages } = await load("stages.mjs");
const { enqueue } = await load("judge.mjs");
const { closeNumpy } = await load("numpy-judge.mjs");
try {
  assert.equal(stages.length, 11);
  for (const [i, name] of ["elaina", "09-nozomi", "anya", "ed"].entries()) {
    const {tests, extraSamples, limitMs} = stages[i + 7];
    assert.equal(tests.length, 5);
    const cases = tests.concat(extraSamples);
    const results = await enqueue({
      code: readFileSync(resolve(source, "problems", name, "solution.py"), "utf8"),
      id: name, signal: new AbortController().signal,
      tests: cases, limitMs, notify: () => {},
    });
    for (const [index, result] of results.entries())
      assert.ok(result.pass, name + " #" + (index+1) + " " + (result.error || "wrong output"));
    console.log(name, results.length, "passed", results.map(r=>Math.round(r.ms)));
  }
} finally {
  await closeNumpy();
}
process.exit(0);
