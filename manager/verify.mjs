import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { io } from "socket.io-client";
import assert from "node:assert/strict";
const cwd = resolve(process.argv[2] || "release/AC-Server-v2.6.0/app");
const size = Number(process.argv[3] || 20);
assert.ok([20, 30].includes(size));
const dir = mkdtempSync(join(tmpdir(), "ac-check-"));
const secret = () => randomBytes(18).toString("hex");
const password = secret(),
  pin = "0542";
const boot = () =>
  spawn(join(cwd, "node.exe"), ["server.mjs"], {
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
let proc = boot();
const sockets = [];
try {
  const address = async () =>
    "http://127.0.0.1:" +
    String((await once(proc.stdout, "data"))[0])
      .trim()
      .split(" ")
      .pop();
  let url = await address();
  function socket(auth) {
    const s = io(url, { auth, transports: ["websocket"], reconnection: false });
    sockets.push(s);
    return s;
  }
  const wait = (s, event) => new Promise((resolve) => s.once(event, resolve));
  const call = (s, name, data) => s.timeout(300000).emitWithAck(name, data);
  let t = socket({ teacher: password });
  await wait(t, "board");
  const directory = wait(t, "directory");
  assert.equal(await call(t, "roster", [{ name: "교실 테스트" }]), "");
  const [team] = await directory;
  assert.deepEqual(Object.keys(team).sort(), ["id", "name"]);
  const group = await Promise.all(
    Array.from({ length: size }, async (_, i) => {
      const s = socket({});
      assert.deepEqual(await wait(s, "directory"), [team]);
      s.once("session", (token) => (s.token = token));
      s.once("entered", (u) => (s.member = u));
      s.emit("login", { team: team.id, name: "학생" + i, pin });
      const { stages } = await wait(s, "progress");
      assert.equal(stages.length, 1);
      assert.equal(stages[0].tests.length, 1);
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
  const guest = socket({});
  await wait(guest, "directory");
  assert.ok((await submit(guest, "print(1)")).error);
  guest.emit("login", { team: team.id, name: "학생0", pin });
  assert.match(await wait(guest, "notice"), /사용 중/);
  assert.ok(await call(t, "roster", []));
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
  const partial = await submit(a, "print(int(input().split()[0]))");
  assert.equal((await state).best[0], 40);
  assert.equal(partial.results.filter((r) => r.input).length, 1);
  const infinite = await submit(a, "while True: pass");
  assert.equal(infinite.results[0].kind, "시간 초과");
  console.log("server checks ok");
  const times = [];
  const start = performance.now();
  await Promise.all(
    group.map(async (s) => {
      const reply = await submit(
        s,
        process.argv.includes("--numpy")
          ? "import numpy as np\nprint(np.int64(1))"
          : "print(1)",
      );
      times.push(Math.round(performance.now() - start));
      assert.equal(
        reply.results?.filter((r) => r.pass).length,
        5,
        JSON.stringify(reply),
      );
    }),
  );
  console.log(
    size,
    "simultaneous submissions passed, median",
    times[Math.floor(size / 2)],
    "p95",
    times[Math.ceil(size * 0.95) - 1],
    "last",
    Math.round(performance.now() - start),
    "ms",
  );
  const member = a.member;
  const moved = wait(a, "entered");
  assert.equal(await call(t, "roster", [{ ...team, name: "이동 테스트" }]), "");
  assert.equal((await moved).team, "이동 테스트");
  const inspect = await call(t, "inspect", { id: member.id, stage: 1 });
  assert.equal(inspect.history.length, 3);
  const sub = inspect.history[0].submission;
  assert.ok(
    (await call(t, "source", { id: member.id, submission: sub })).includes(
      "print",
    ),
  );
  assert.equal(
    await call(group[1], "source", { id: member.id, submission: sub }),
    null,
  );
  const revoke = wait(a, "revoked");
  a.emit("logout");
  await revoke;
  guest.emit("login", { team: team.id, name: "학생0", pin });
  await wait(guest, "duplicate");
  const request = wait(t, "board");
  guest.emit("login", { team: team.id, name: "학생0", pin, resume: true });
  const key = (await request).find((r) => r.id === member.id).request;
  assert.ok(key);
  const denied = wait(guest, "notice");
  assert.equal(await call(t, "admit", { key, accept: false }), "");
  assert.match(await denied, /승인되지/);
  assert.ok((await submit(guest, "print(1)")).error);
  console.log("rename, privacy, duplicate and rejection ok");
  const b = group[1];
  assert.equal(await call(b, "draft", { stage: 2, code: "print(345)" }), true);
  const saved = wait(t, "backups");
  assert.equal(await call(t, "backup", null), "");
  const file = (await saved).find((f) => f.includes("manual"));
  assert.ok(file);
  assert.ok(await call(t, "backup", file));
  assert.equal(await call(b, "draft", { stage: 2, code: "print(456)" }), true);
  const final = wait(b, "final");
  t.emit("finish", true);
  const report = await final;
  assert.equal(report.players.length, size);
  assert.ok(report.players.every((p) => p.rank === 1 && p.total === 100));
  assert.equal(report.players.filter((p) => p.best).length, 1);
  assert.ok((await submit(b, "print(1)")).error);
  const exited = once(proc, "exit");
  proc.kill();
  await exited;
  proc = boot();
  url = await address();
  t = socket({ teacher: password });
  assert.equal((await wait(t, "final")).players.length, size);
  const rejoined = await Promise.all(
    group.slice(1).map(async (s) => {
      const reconnect = socket({ token: s.token });
      assert.equal((await wait(reconnect, "final")).players.length, size);
      return reconnect;
    }),
  );
  const loaded = wait(rejoined[0], "progress");
  t.emit("finish", false);
  assert.equal((await loaded).stages.length, 2);
  assert.equal(await call(rejoined[0], "load", 2), "print(456)");
  const paused = wait(t, "paused");
  t.emit("pause", true);
  assert.equal(await paused, true);
  const lost = wait(rejoined[0], "revoked");
  assert.equal(await call(t, "backup", file), "");
  await lost;
  const restored = await call(t, "inspect", {
    id: group[1].member.id,
    stage: 2,
  });
  assert.equal(restored.draft.code, "print(345)");
  assert.equal(
    (await call(t, "inspect", { id: group[1].member.id, stage: 1 })).history
      .length,
    1,
  );
  console.log("finish, restart, reconnect, undo, snapshot restore ok");
} finally {
  for (const s of sockets) s.disconnect();
  proc.kill();
}
