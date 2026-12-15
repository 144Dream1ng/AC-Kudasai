import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { io } from "socket.io-client";
import assert from "node:assert/strict";
const cwd = resolve(process.argv[2] || "release/AC-Server/app");
const dir = mkdtempSync(join(tmpdir(), "ac-check-"));
const secret = () => randomBytes(18).toString("hex");
const password = secret(),
  pin = secret();
const proc = spawn(join(cwd, "node.exe"), ["server.mjs"], {
  cwd,
  windowsHide: true,
  env: {
    ...process.env,
    HOST: "127.0.0.1",
    PORT: "0",
    DATA_DIR: dir,
    TEACHER_PASSWORD: password,
    CLASS_PASSWORD: pin,
  },
  stdio: ["ignore", "pipe", "inherit"],
});
const sockets = [];
try {
  const url =
    "http://127.0.0.1:" +
    String((await once(proc.stdout, "data"))[0])
      .trim()
      .split(" ")
      .pop();
  function socket(auth) {
    const s = io(url, { auth, transports: ["websocket"], reconnection: false });
    sockets.push(s);
    return s;
  }
  const wait = (s, event) => new Promise((resolve) => s.once(event, resolve));
  const call = (s, name, data) => s.timeout(100000).emitWithAck(name, data);
  const t = socket({ teacher: password });
  await wait(t, "board");
  const group = await Promise.all(
    Array.from({ length: 30 }, async (_, i) => {
      const s = socket({ token: secret() });
      await wait(s, "guest");
      s.emit("join", { team: "ABCD"[i % 4], name: "student" + i, pin });
      assert.equal((await wait(s, "progress")).stages.length, 0);
      return s;
    }),
  );
  const a = group[0];
  const submit = (s, code, stage = 1) =>
    call(s, "submit", {
      stage,
      code,
      submission: secret(),
      score: 100,
      bytes: 0,
      ms: 0,
    });
  assert.ok((await submit(a, "print(1)")).error);
  t.emit("switch", true);
  const first = await wait(a, "progress");
  assert.equal(first.stages[0].tests.length, 1);
  assert.equal(
    await call(a, "score", {
      stage: 1,
      score: 100,
      submission: secret(),
      bytes: 1,
      ms: 0,
    }),
    false,
  );
  assert.ok((await submit(a, "print(1)", 2)).error);
  const state = wait(a, "progress");
  const partial = await submit(a, "print(1)");
  assert.equal((await state).best[0], 40);
  assert.equal(partial.results.filter((r) => r.input).length, 1);
  const infinite = await submit(a, "while True: pass");
  assert.equal(infinite.results[0].kind, "시간 초과");
  console.log("server checks ok");
  const start = performance.now();
  await Promise.all(
    group.map(async (s) => {
      const reply = await submit(
        s,
        "n,k=map(int,input().split())\\nprint((n+k-1)//k)".replace("\\n", "\n"),
      );
      assert.equal(
        reply.results?.filter((r) => r.pass).length,
        5,
        JSON.stringify(reply),
      );
    }),
  );
  console.log(
    "30 simultaneous submissions passed",
    Math.round(performance.now() - start),
    "ms",
  );
} finally {
  for (const s of sockets) s.disconnect();
  proc.kill();
}
