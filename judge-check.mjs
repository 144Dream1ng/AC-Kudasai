import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { closeNumpy } from "./numpy-judge.mjs";
import { enqueue } from "./judge.mjs";
import { stages } from "./stages.mjs";

let nextId = 1;

async function run(code, tests) {
  const progress = [];
  const results = await enqueue({
    id: nextId++,
    code,
    tests,
    signal: new AbortController().signal,
    notify: (n) => progress.push(n),
  });
  return { results, progress };
}

const checks = [];
const check = (name, fn) => checks.push([name, fn]);

const stage = (id) => stages.find((s) => s.id === id);
const testsFor = (id) => stage(id).tests;

const correctSolutions = [
  ...["frieren", "miku", "yuuka"].map((name, i) => ({
    id: i + 5,
    code: readFileSync("problems/" + name + "/solution.py", "utf8"),
  })),
  {
    id: 1,
    code: `print(1)`,
  },
  {
    id: 2,
    code: readFileSync("problems/rezero/solution.py", "utf8"),
  },
  {
    id: 3,
    code: readFileSync("problems/denji/solution.py", "utf8"),
  },
  {
    id: 4,
    code: readFileSync("problems/hitori/solution.py", "utf8"),
  },
];

for (const { id, code } of correctSolutions) {
  check(`stage ${id} correct solution passes every test`, async () => {
    const tests = testsFor(id);
    const { results, progress } = await run(code, tests);

    assert.deepEqual(
      progress,
      tests.map((_, i) => i + 1),
    );
    assert.equal(results.length, tests.length);

    results.forEach((result, i) => {
      assert.equal(result.pass, true, `test ${i + 1} should pass`);
      assert.equal(result.kind, "정답", `test ${i + 1} should be 정답`);
      assert.equal(typeof result.ms, "number");
      assert.ok(result.ms >= 0);
      assert.equal("input" in result, false);
      assert.equal("error" in result, false);
    });
  });
}

const wrongSolutions = [
  {
    id: 1,
    code: `print(int(input().split()[0]))`,
    expectedPass: 2,
    firstFail: { input: "999999 999 10 0", expected: "1", output: "999999" },
  },
  {
    id: 2,
    code: `print(0, 0, 1)`,
    expectedPass: 1,
    firstFail: {
      input: testsFor(2)[0][0],
      expected: "300 80 2",
      output: "0 0 1",
    },
  },
  {
    id: 3,
    code: `input()\nprint(sum(map(int,input().split())))`,
    expectedPass: 1,
    firstFail: { input: testsFor(3)[0][0], expected: "33", output: "47" },
  },
  {
    id: 4,
    code: `print(7)`,
    expectedPass: 1,
    firstFail: { input: testsFor(4)[1][0], expected: "21", output: "7" },
  },
];

for (const { id, code, expectedPass, firstFail } of wrongSolutions) {
  check(`stage ${id} wrong solution reports partial counts`, async () => {
    const tests = testsFor(id);
    const { results, progress } = await run(code, tests);
    const expectedFail = tests.length - expectedPass;

    assert.deepEqual(
      progress,
      tests.map((_, i) => i + 1),
    );
    assert.equal(results.length, tests.length);
    assert.equal(results.filter((r) => r.pass).length, expectedPass);
    assert.equal(results.filter((r) => r.kind === "정답").length, expectedPass);
    assert.equal(results.filter((r) => r.kind === "오답").length, expectedFail);

    const firstFailedIndex = results.findIndex((r) => !r.pass);
    assert.notEqual(firstFailedIndex, -1);

    results.forEach((result) => {
      assert.equal(typeof result.ms, "number");
      assert.ok(!result.error);
      assert.equal(result.pass, result.kind === "정답");
    });

    const firstFailed = results[firstFailedIndex];
    assert.equal(firstFailed.input, firstFail.input);
    assert.equal(firstFailed.expected, firstFail.expected);
    assert.equal(firstFailed.output, firstFail.output);

    results.forEach((result, i) => {
      if (i === firstFailedIndex) return;
      assert.equal(
        "input" in result,
        false,
        "detail belongs to first failure only",
      );
      assert.equal("expected" in result, false);
      assert.equal("output" in result, false);
      assert.equal("error" in result, false);
    });
  });
}

check("trailing whitespace in output is ignored", async () => {
  const tests = testsFor(1);
  const code = `print(1, end="  \\t\\n\\n")`;
  const { results } = await run(code, tests);

  assert.equal(results.length, tests.length);
  assert.ok(results.every((r) => r.pass && r.kind === "정답"));
});

check("leading whitespace in output is a wrong answer", async () => {
  const tests = testsFor(1);
  const code = `print(" 1")`;
  const { results } = await run(code, tests);

  assert.equal(results.length, tests.length);
  assert.ok(results.every((r) => !r.pass && r.kind === "오답" && !r.error));
  assert.equal(results[0].input, "999999 999 10 0");
  assert.equal(results[0].expected, "1");
  assert.equal(results[0].output, " 1");
});

check("syntax error fails every test as a runtime error", async () => {
  const tests = testsFor(1);
  const code = `def broken(:\n    pass`;
  const { results } = await run(code, tests);

  assert.equal(results.length, tests.length);
  results.forEach((result, i) => {
    assert.equal(result.pass, false);
    assert.equal(result.kind, "실행 오류", `test ${i + 1} should be 실행 오류`);
    if ("output" in result) assert.equal(result.output, "");
    if ("error" in result) assert.ok(result.error.length > 0);
  });
  assert.match(results[0].error, /SyntaxError/);
  assert.equal(results[0].input, tests[0][0]);
  assert.equal(results[0].expected, tests[0][1]);
  assert.equal("input" in results[1], false);
});

check("runtime exception fails every test as a runtime error", async () => {
  const tests = testsFor(1);
  const code = `print(1 / 0)`;
  const { results } = await run(code, tests);

  assert.equal(results.length, tests.length);
  results.forEach((result) => {
    assert.equal(result.pass, false);
    assert.equal(result.kind, "실행 오류");
    if ("output" in result) assert.equal(result.output, "");
    if ("error" in result) assert.ok(result.error.length > 0);
  });
  assert.match(results[0].error, /ZeroDivisionError/);
  assert.equal(results[0].input, tests[0][0]);
  assert.equal(results[0].expected, tests[0][1]);
  assert.equal("input" in results[1], false);
});

check("timeout marks the test and leaves later tests unrun", async () => {
  const tests = testsFor(1).slice(0, 3);
  const code = `while True:\n    pass`;
  const { results, progress } = await run(code, tests);

  assert.deepEqual(progress, [1]);
  assert.equal(results.length, tests.length);

  assert.equal(results[0].pass, false);
  assert.equal(results[0].kind, "시간 초과");
  assert.equal(results[0].ms, 2000);
  assert.equal(results[0].error, "시간 초과 · 2초");
  assert.equal(results[0].input, tests[0][0]);
  assert.equal(results[0].expected, tests[0][1]);
  assert.equal(results[0].output, "");

  for (const result of results.slice(1)) {
    assert.deepEqual(result, { pass: false, kind: "미실행", ms: null });
  }
});

check("seeded cross-check of 56 extra inputs", async () => {
  let seed = 101;
  const rand = () => 1 + ((seed = (seed * 48271) % 2147483647) % 200);
  for (const { id, code } of correctSolutions) {
    const tests = Array.from({ length: 8 }, () => {
      const n = rand(),
        k = rand();

      if (id === 1) return [`${n} ${k} ${rand()} ${rand() % 101}`, "1"];
      if (id === 2)
        return [
          `6\nEXP ${n}\nSAVE\nEXP ${k}\nDIE\nDIE\nEXP ${k}`,
          `${n + k} ${k} 2`,
        ];
      if (id === 3) {
        const a = Array.from({ length: 9 }, rand);
        let best = 0;
        for (let mask = 0; mask < 512; mask++) {
          if (mask & (mask >> 1) & (mask >> 2)) continue;
          best = Math.max(
            best,
            a.reduce((s, x, j) => s + ((mask >> j) & 1) * x, 0),
          );
        }
        const goal = 4 * k;
        return [`9 ${goal}\n${a.join(" ")}`, String(best >= goal ? best : -1)];
      }
      if (id === 4) {
        return [`3 2\n1 2 ${n}\n2 3 ${k}`, String(n + k + Math.max(n, k))];
      }
      if (id === 5) {
        const w = 3 + n % 50;
        return [["3 " + w, ...Array(3).fill("#".repeat(w)), "###", "###", "###"].join("\n"), String(w - 2)];
      }
      if (id === 6) {
        const w = 1 + n % 35;
        const pixels = Array(w).fill("50A0BE").join(" ");
        const points = Array.from({length:w}, (_, x) => x + " 0");
        return ["1 " + w + " " + w + "\n0 0\n0 " + (w-1) + "\n" + pixels, [w, ...points].join("\n")];
      }
      if (id === 7) {
        const size = 1 + n % 8;
        const view = Array(size).fill("#".repeat(size)).join("\n");
        return [size + " " + k + ("\n1 " + (k%4) + "\n" + view).repeat(3), String(343 * size**3 * k)];
      }
      throw Error("Missing generator for stage " + id);
    });
    assert.ok((await run(code, tests)).results.every((r) => r.pass));
  }
});
check("cancelling a queued submission frees its slot immediately", async () => {
  const controllers = Array.from({ length: 5 }, () => new AbortController());
  const positions = [];
  const work = controllers.map((c, i) =>
    enqueue({
      id: "cancel-test-" + i,
      signal: c.signal,
      notify: () => {},
      waiting: (n) => (positions[i] = n),
      tests: [["", "1"]],
      code: "print(1)",
    }),
  );
  const settled = Promise.allSettled(work);
  assert.equal(positions[4], 2);
  controllers[3].abort();
  assert.equal(positions[4], 1);
  const results = await settled;
  assert.equal(results[3].status, "rejected");
  assert.ok(results[4].value[0].pass);
});
check("NumPy partial credit, fresh imports and first error", async () => {
  const { results } = await run(
    "import numpy as np\\nnp.flag=getattr(np,'flag',0)+1\\nprint(int(np.sum([np.flag,int(input())])))".replaceAll(
      "\\n",
      "\n",
    ),
    [
      ["1", "2"],
      ["2", "4"],
      ["3", "4"],
      ["4", "5"],
      ["5", "6"],
    ],
  );
  assert.deepEqual(
    results.map((r) => r.pass),
    [true, false, true, true, true],
  );
  assert.equal(results[1].output, "3");
});
check("NumPy timeout, skipped cases, recovery", async () => {
  const { results } = await run("from numpy import array\nwhile True: pass", [
    ["", ""],
    ["", ""],
  ]);
  assert.deepEqual(
    results.map((r) => r.kind),
    ["시간 초과", "미실행"],
  );
  assert.ok(
    (await run("from numpy import arange\nprint(arange(4).sum())", [["", "6"]]))
      .results[0].pass,
  );
});
let failed = 0;
for (const [name, fn] of checks) {
  try {
    await fn();
    console.log(`ok - ${name}`);
  } catch (error) {
    failed++;
    console.error(`not ok - ${name}`);
    console.error(error);
  }
}

await closeNumpy();
process.exit(failed ? 1 : 0);
