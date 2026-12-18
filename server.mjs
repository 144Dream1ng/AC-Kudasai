import { recovery, summary } from "./room.mjs";
import { closeNumpy } from "./numpy-judge.mjs";
import { enqueue } from "./judge.mjs";
import QRCode from "qrcode";
import { createInterface } from "node:readline";
import { join } from "node:path";
const managed = process.env.AC_MANAGER === "1";
import { stages } from "./stages.mjs";
import { randomInt } from "node:crypto";
import { createServer } from "node:http";
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  existsSync,
  createReadStream,
  statSync,
} from "node:fs";
import { resolve, sep, extname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { randomBytes, createHash } from "node:crypto";
import { Server } from "socket.io";
const dir = process.env.DATA_DIR || "data";
mkdirSync(dir, { recursive: true });
const pw = dir + "/teacher.txt";
if (!process.env.TEACHER_PASSWORD && !existsSync(pw))
  writeFileSync(pw, randomBytes(9).toString("base64url"), { mode: 0o600 });
const password =
  process.env.TEACHER_PASSWORD || readFileSync(pw, "utf8").trim();
if (!password) throw Error("Empty password");
const db = new DatabaseSync(dir + "/room-v2.sqlite");
db.exec(`CREATE TABLE IF NOT EXISTS teams(id TEXT PRIMARY KEY,name TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS users(num INTEGER PRIMARY KEY AUTOINCREMENT,id TEXT UNIQUE,name TEXT,team TEXT,tid TEXT,code TEXT UNIQUE,session TEXT,started INTEGER,present INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS drafts(id TEXT,stage INTEGER,code TEXT,stamp INTEGER,PRIMARY KEY(id,stage));
CREATE TABLE IF NOT EXISTS attempts(id TEXT,submission TEXT,score INTEGER,stamp INTEGER,stage INTEGER,bytes INTEGER,ms REAL,code TEXT,PRIMARY KEY(id,submission));`);
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".wasm": "application/wasm",
  ".woff2": "font/woff2",
  ".json": "application/json",
  ".svg": "image/svg+xml",
};
const server = createServer((req, res) => {
  const url = req.url.split("?")[0];
  if (url === "/runner.js")
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'none'",
    );
  const root = resolve(
    url.startsWith("/py/") ? "node_modules/pyodide" : "dist",
  );
  const path = resolve(
    root,
    url.startsWith("/py/")
      ? url.slice(4)
      : ["/", "/teacher"].includes(url)
        ? "index.html"
        : url.slice(1),
  );
  if (
    !path.startsWith(root + sep) ||
    !statSync(path, { throwIfNoEntry: false })?.isFile()
  ) {
    res.writeHead(404);
    return res.end();
  }
  if (url !== "/runner.js")
    res.setHeader(
      "Content-Security-Policy",
      "frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
    );
  res.writeHead(200, {
    "Content-Type": types[extname(path)] || "application/octet-stream",
    "Cache-Control": path.endsWith(".html") ? "no-store" : "no-cache",
    "X-Frame-Options": "DENY",
  });
  createReadStream(path).pipe(res);
});
const io = new Server(server, {
  maxHttpBufferSize: 1048576,
  allowRequest: (req, cb) =>
    cb(
      null,
      !req.headers.origin ||
        req.headers.origin === "http://" + req.headers.host ||
        req.headers.origin === "https://" + req.headers.host,
    ),
});

const studentFile = dir + "/class.txt";
function classPassword() {
  const configured = process.env.CLASS_PASSWORD;
  if (configured !== undefined) {
    if (!/^\d{4}$/.test(configured) || configured === password)
      throw Error("CLASS_PASSWORD must be four digits distinct from the teacher password");
    return configured;
  }
  const existing = existsSync(studentFile) ? readFileSync(studentFile, "utf8").trim() : "";
  if (/^\d{4}$/.test(existing) && existing !== password) return existing;
  let next;
  do {
    next = String(randomInt(10000)).padStart(4, "0");
  } while (next === password);
  writeFileSync(studentFile, next, { mode: 0o600 });
  return next;
}
const pin = classPassword();
const online = new Map(),
  controllers = new Set();
const uid = () => randomBytes(18).toString("hex");
const valid = (s) => typeof s === "string" && /^[a-f0-9]{36}$/.test(s);
const digest = (s) => createHash("sha256").update(s).digest("hex");
const user = db.prepare("SELECT * FROM users WHERE id=? AND present=1");
const directory = () =>
  db.prepare("SELECT id,name FROM teams ORDER BY rowid").all();
const normalize = (s) => s.normalize("NFKC").trim().replace(/\s+/gu, " ");
const canonical = (s) => normalize(s).toLowerCase();
function changeRoster(teams) {
  if (!Array.isArray(teams)) throw Error("팀 목록을 확인하세요.");
  const existing = new Set(directory().map((t) => t.id)),
    names = new Set();
  const clean = teams.map((t) => {
    const name = typeof t?.name === "string" ? normalize(t.name) : "";
    if (!name || name.length > 48 || /[\p{Cc}\p{Cf}]/u.test(name))
      throw Error("팀 이름을 1~48자로 입력하세요.");
    if (names.has(canonical(name))) throw Error("중복된 팀 이름이 있어요.");
    names.add(canonical(name));
    if (t.id && !existing.delete(t.id))
      throw Error("팀 목록이 변경됐어요. 다시 확인하세요.");
    return { id: t.id || uid(), name };
  });
  for (const tid of existing)
    if (db.prepare("SELECT 1 FROM users WHERE present=1 AND tid=?").get(tid))
      throw Error("참여 기록이 있는 팀은 삭제할 수 없어요.");
  db.exec("BEGIN");
  try {
    db.exec("DELETE FROM teams");
    for (const { id, name } of clean) {
      db.prepare("INSERT INTO teams(id,name) VALUES(?,?)").run(id, name);
      db.prepare("UPDATE users SET team=? WHERE tid=? AND present=1").run(
        name,
        id,
      );
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
const requests = new Map();
function clearRequest(s) {
  const key = s.data.request;
  if (!key) return;
  requests.delete(key);
  delete s.data.request;
}
function cancelRequests() {
  for (const { client } of [...requests.values()]) {
    clearRequest(client);
    client.emit("notice", "수업 상태가 바뀌었어요. 다시 입장해 주세요.");
  }
}
const records = db.prepare(
  "SELECT u.id,u.name,u.team,a.stage,a.score,a.bytes,round(a.ms,2) ms,a.stamp FROM attempts a JOIN users u ON a.id=u.id WHERE u.present=1 AND stage=? ORDER BY stamp DESC",
);
const bests = db.prepare(
  "SELECT stage,max(score) best FROM attempts WHERE id=? GROUP BY stage",
);
function progress(id) {
  const byStage = Object.fromEntries(
    bests.all(id).map((r) => [r.stage, r.best]),
  );
  const best = enabled.map((stage) => byStage[stage] ?? null);
  const next = best.findIndex((n) => n !== 100);
  return { best, accessible: next < 0 ? enabled : enabled.slice(0, next + 1) };
}
const roster = db.prepare(
  "SELECT u.id,u.name,u.num,u.team,u.started,count(a.score) attempts,max(a.stamp) stamp,count(distinct case when score=100 then stage end) solved FROM users u LEFT JOIN attempts a ON a.id=u.id AND a.stage IN (SELECT value FROM json_each(?)) WHERE present=1 GROUP BY u.id ORDER BY u.num",
);
const backups = recovery(db, dir);
let paused, ended, enabled;
const allIds = stages.map(s => s.id);
const activeRows = () => roster.all(JSON.stringify(enabled));
const selection = () => ({
  enabled,
  problems: stages.map(({id, title}) => ({id, title})),
});
function readState() {
  const row = db.prepare("SELECT * FROM lesson").get();
  const saved = db.prepare("SELECT ids FROM stage_selection").get();
  const ids = saved ? JSON.parse(saved.ids) : allIds;
  enabled = allIds.filter(id => ids.includes(id));
  paused = !!row.paused;
  ended = !!row.ended;
}
readState();
function autoBackup() {
  try {
    backups.snapshot("auto");
    io.to("teachers").emit("backups", backups.list());
  } catch {
    io.to("teachers").emit(
      "backupError",
      "자동 백업 실패 · 저장 공간을 확인하세요.",
    );
  }
}
setInterval(autoBackup, 300000).unref();
function finishReport() {
  const rows = activeRows().map((r) => ({ ...r, best: progress(r.id).best }));
  const report = summary(
    rows,
    db
      .prepare(
        "SELECT a.id,a.stage,a.score,a.bytes,a.stamp FROM attempts a JOIN users u ON a.id=u.id WHERE u.present=1 AND u.started IS NOT NULL ORDER BY a.stamp,a.rowid",
      )
      .all().filter(r => enabled.includes(r.stage)),
    enabled.length,
  );
  return { ...report, enabled };
}
function announce() {
  io.to("teachers").emit("selection", selection());
  io.to("teachers").emit("paused", paused);
  io.to("teachers").emit("final", ended ? finishReport() : null);
  io.to("teachers").emit("backups", backups.list());
  for (const id of online.keys()) refresh(id);
  board();
}
function changeState(p, e) {
  db.prepare("UPDATE lesson SET paused=?,ended=?").run(+p, +e);
  paused = p;
  ended = e;
  if (p || e) for (const c of controllers) c.abort();
  announce();
  if (p || e) autoBackup();
}
const counts = db.prepare(
  "SELECT stage,count(*) n,max(CASE WHEN score=100 THEN stamp END) success FROM attempts WHERE id=? GROUP BY stage",
);
function board() {
  if (managed)
    console.log(
      "STATUS|" +
        online.size +
        "|" +
        (ended
          ? "ended"
          : paused
            ? "paused"
            : Number([...online.values()].some((s) => s.data.open))),
    );
  if (io.sockets.adapter.rooms.has("teachers"))
    io.to("teachers").emit(
      "board",
      activeRows().map((row) => ({
        ...row,
        online: online.has(row.id),
        request: [...requests.entries()].find(
          ([, r]) => r.userId === row.id,
        )?.[0],
        counts: counts.all(row.id).filter(r => enabled.includes(r.stage)),
        best: progress(row.id).best,
      })),
    );
}
function refresh(id) {
  const s = online.get(id);
  if (!s) return;
  const u = user.get(id);
  if (!u) return kick(s);
  const { best, accessible } = progress(id);
  s.data.open = !!u.started && !paused && !ended;
  if (ended && u.started) {
    const report = finishReport();
    s.emit("final", {
      ...report,
      players: report.players
        .filter((p) => p.rank <= 3 || p.id === id)
        .map((p) =>
          p.id === id
            ? p
            : {
                id: p.id,
                name: p.name,
                num: p.num,
                rank: p.rank,
                total: p.total,
                team: p.team,
              },
        ),
    });
  } else s.emit("final", ended ? { players: [], teams: [], awards: [], enabled } : null);
  s.emit("entered", {
    id,
    name: u.name,
    team: u.team,
    started: u.started,
    paused,
  });
  s.emit("lesson", s.data.open);
  s.emit("progress", {
    best,
    enabled,
    stages: s.data.open
      ? accessible.map(id => stages[id-1])
          .map((stage) => ({ ...stage, tests: [stage.tests[0]] }))
      : [],
    history: s.data.open
      ? db
          .prepare(
            "SELECT submission,stage,score,bytes,ms,stamp FROM attempts WHERE id=? ORDER BY stamp DESC",
          )
          .all(id).filter(r => accessible.includes(r.stage))
      : [],
  });
  for (const i of allIds) {
    if (!s.data.open || !accessible.includes(i)) {
      s.leave("stats" + i);
      continue;
    }
    s.join("stats" + i);
    s.emit("stats", i, records.all(i));
  }
}
function kick(s) {
  if (s) {
    s.emit("revoked");
    s.disconnect(true);
  }
}
const attempts = new Map();
function verify(s, key, ok) {
  const now = Date.now(),
    a = attempts.get(key) || { until: now + 60000, count: 0 };
  if (a.until < now) {
    a.count = 0;
    a.until = now + 60000;
  }
  if (a.count >= 6) {
    s.emit("notice", "입력 횟수를 초과했어요. 1분 후 다시 시도하세요.");
    return false;
  }
  if (ok) {
    attempts.delete(key);
    return true;
  }
  a.count++;
  attempts.set(key, a);
  s.emit("notice", "수업 비밀번호를 확인해 주세요.");
  return false;
}
const draft = db.prepare(
  "SELECT code,stamp FROM drafts WHERE id=? AND stage=?",
);
const source = db.prepare(
  "SELECT code,stage FROM attempts WHERE id=? AND submission=?",
);
function teacherEvents(s) {
  s.join("teachers");
  s.emit("selection", selection());
  s.on("setSelection", (q, ack) => {
    if (typeof ack !== "function") return;
    if (ended) return ack("종료를 취소한 뒤 문제를 변경하세요.");
    if (!Array.isArray(q?.ids) || q.ids.length > stages.length ||
        new Set(q.ids).size !== q.ids.length || !q.ids.every(id => allIds.includes(id)))
      return ack("문제 번호를 확인하세요.");
    if (JSON.stringify(q.previous) !== JSON.stringify(enabled))
      return ack("다른 화면에서 설정이 바뀌었어요. 문제를 다시 선택하세요.");
    const ids = allIds.filter(id => q.ids.includes(id));
    try {
      db.prepare("INSERT OR REPLACE INTO stage_selection VALUES(1,?)").run(JSON.stringify(ids));
    } catch {
      return ack("문제 설정을 저장하지 못했어요.");
    }
    enabled = ids;
    for (const c of controllers)
      if (!progress(c.student).accessible.includes(c.stage)) c.abort();
    announce();
    ack("");
  });
  s.emit("pin", pin);
  s.emit("paused", paused);
  s.emit("final", ended ? finishReport() : null);
  s.emit("backups", backups.list());
  s.on("finish", (v) => {
    if (typeof v === "boolean" && v !== ended) changeState(paused, v);
  });
  s.on("backup", (name, ack) => {
    if (typeof ack !== "function") return;
    try {
      if (name === null) backups.snapshot();
      else {
        if (!paused && !ended) return ack("먼저 수업을 일시정지하세요.");
        backups.restore(name);
        readState();
        cancelRequests();
        for (const client of [...online.values()]) kick(client);
        io.emit("directory", directory());
        announce();
        io.to("teachers").emit("restored");
      }
      io.to("teachers").emit("backups", backups.list());
      ack("");
    } catch {
      ack("백업 작업 실패 · 파일과 디스크 공간을 확인하세요.");
    }
  });
  s.emit("directory", directory());
  board();
  s.on("pause", (v) => {
    if (typeof v !== "boolean") return;
    if (!ended) changeState(v, false);
  });
  s.on("roster", (teams, ack) => {
    if (typeof ack !== "function") return;
    try {
      if (ended) return ack("수업 종료를 취소한 뒤 수정하세요.");
      changeRoster(teams);
    } catch (e) {
      return ack(
        e.message.startsWith("UNIQUE")
          ? "같은 팀 이름이 두 번 있어요."
          : e.message,
      );
    }
    io.emit("directory", directory());
    for (const id of online.keys()) refresh(id);
    board();
    ack("");
  });
  s.on("admit", (data, ack) => {
    const { key, accept } = data ?? {};
    if (typeof ack !== "function") return;
    const req = requests.get(key);
    if (!req) return ack("만료된 요청이에요.");
    const u = user.get(req.userId);
    clearRequest(req.client);
    if (accept === true && u && !online.has(u.id) && req.client.connected)
      req.admit(u);
    else req.client.emit("notice", "재입장 요청이 승인되지 않았어요.");
    board();
    ack("");
  });
  s.on("inspect", (q, ack) => {
    if (
      typeof ack !== "function" ||
      !valid(q?.id) ||
      !user.get(q.id) ||
      !Number.isInteger(q.stage)
    )
      return;
    ack({
      draft: draft.get(q.id, q.stage),
      history: db
        .prepare(
          "SELECT submission,stamp,score FROM attempts WHERE id=? AND stage=? ORDER BY stamp DESC",
        )
        .all(q.id, q.stage),
    });
  });
  s.on("source", (q, ack) => {
    if (typeof ack === "function" && valid(q?.id) && valid(q?.submission))
      ack(source.get(q.id, q.submission)?.code ?? null);
  });
}
io.on("connection", (socket) => {
  const { token, teacher } = socket.handshake.auth;
  if (
    teacher === password &&
    socket.request.socket.remoteAddress === socket.request.socket.localAddress
  )
    return teacherEvents(socket);
  if (teacher !== undefined) return socket.emit("denied");
  let id, pending;
  function enter(u) {
    id = u.id;
    for (const { client, userId } of [...requests.values()])
      if (userId === id) {
        clearRequest(client);
        client.emit("notice", "기존 기기에서 다시 연결됐어요.");
      }
    kick(online.get(id));
    online.set(id, socket);
    refresh(id);
    board();
  }
  socket.emit("directory", directory());
  if (valid(token)) {
    const u = db
      .prepare("SELECT * FROM users WHERE session=? AND present=1")
      .get(digest(token));
    if (u) enter(u);
    else socket.emit("expired");
  }
  function admit(u) {
    clearRequest(socket);
    const key = uid();
    db.prepare(
      "UPDATE users SET session=?,started=coalesce(started,?) WHERE id=?",
    ).run(digest(key), Date.now(), u.id);
    socket.emit("session", key);
    enter(u);
  }
  socket.on("login", (q) => {
    if (id) return;
    if (socket.data.request) {
      clearRequest(socket);
      board();
    }
    const team =
      valid(q?.team) &&
      db.prepare("SELECT * FROM teams WHERE id=?").get(q.team);
    const name = typeof q?.name === "string" ? normalize(q.name) : "";
    if (!team) return socket.emit("notice", "팀을 다시 선택해 주세요.");
    if (!name || name.length > 20 || /[\p{Cc}\p{Cf}]/u.test(name))
      return socket.emit("notice", "닉네임을 1~20자로 입력해 주세요.");
    if (
      !verify(
        socket,
        "join:" +
          socket.handshake.address +
          ":" +
          team.id +
          ":" +
          canonical(name),
        q.pin === pin,
      )
    )
      return;
    const matches = db
      .prepare("SELECT id,name FROM users WHERE tid=? AND present=1")
      .all(team.id)
      .filter((r) => canonical(r.name) === canonical(name));
    if (matches.length) {
      const userId = matches[0].id;
      if (matches.length > 1 || online.has(userId))
        return socket.emit(
          "notice",
          "같은 팀에서 이미 사용 중인 닉네임이에요.",
        );
      if (!q.resume)
        return socket.emit(
          "duplicate",
          "이미 기록이 있는 닉네임이에요. 본인 기록이라면 재입장을 요청하세요.",
        );
      if ([...requests.values()].some((r) => r.userId === userId))
        return socket.emit("notice", "이미 재입장 요청이 있어요.");
      const key = uid();
      socket.data.request = key;
      requests.set(key, { client: socket, userId, admit });
      socket.emit(
        "notice",
        "강사에게 재입장을 요청했어요. 이 탭에서 기다려 주세요.",
      );
      board();
      return;
    }
    if (q.resume)
      return socket.emit(
        "notice",
        "기존 기록을 찾지 못했어요. 다시 입장해 주세요.",
      );
    if (ended || paused)
      return socket.emit(
        "notice",
        ended
          ? "수업이 종료됐어요."
          : "수업이 일시정지됐어요. 재개 후 입장해 주세요.",
      );
    const newId = uid();
    db.prepare(
      "INSERT INTO users(id,name,team,tid,started) VALUES(?,?,?,?,?)",
    ).run(newId, name, team.name, team.id, Date.now());
    admit(user.get(newId));
  });
  const live = () => id && online.get(id) === socket;
  const allowed = (stage) =>
    live() &&
    socket.data.open &&
    Number.isInteger(stage) &&
    stage >= 1 &&
    progress(id).accessible.includes(stage);
  socket.on("unlock", (value) => {
    if (
      !live() ||
      paused ||
      ended ||
      !verify(socket, "pin" + id, value === pin)
    )
      return;
    db.prepare("UPDATE users SET started=coalesce(started,?) WHERE id=?").run(
      Date.now(),
      id,
    );
    refresh(id);
    board();
  });
  socket.on("logout", () => {
    if (live()) {
      db.prepare("UPDATE users SET session=NULL WHERE id=?").run(id);
      kick(socket);
    }
  });
  socket.on("load", (stage, ack) => {
    if (typeof ack === "function")
      ack(allowed(stage) ? draft.get(id, stage)?.code ?? null : null);
  });
  socket.on("source", (q, ack) => {
    if (
      typeof ack === "function" &&
      live() &&
      socket.data.open &&
      valid(q?.submission)
    )
    {
      const attempt = source.get(id, q.submission);
      ack(allowed(attempt?.stage) ? attempt.code : null);
    }
  });
  socket.on("draft", (q, ack) => {
    if (typeof ack !== "function") return;
    if (
      !allowed(q?.stage) ||
      typeof q.code !== "string" ||
      Buffer.byteLength(q.code) > 32768
    )
      return ack(false);
    db.prepare("INSERT OR REPLACE INTO drafts VALUES(?,?,?,?)").run(
      id,
      q.stage,
      q.code,
      Date.now(),
    );
    ack(true);
  });

  socket.on("score", (_, ack) => {
    if (typeof ack === "function") ack(false);
  });
  socket.on("cancel", () => pending?.abort());
  socket.on("submit", async (data, ack) => {
    if (typeof ack !== "function") return;
    if (
      !id ||
      !allowed(data?.stage) ||
      pending ||
      !Number.isInteger(data?.stage) ||
      data.stage < 1 ||
      !valid(data.submission) ||
      typeof data.code !== "string" ||
      Buffer.byteLength(data.code) > 32768 ||
      data.code.includes("\u0000")
    )
      return ack({ error: "제출 조건을 확인해 주세요." });
    const controller = (pending = new AbortController());
    controller.stage = data.stage;
    controller.student = id;
    controllers.add(controller);
    try {
      const { stage, code, submission } = data;
      const results = await enqueue({
        id,
        code,
        tests: stages[stage - 1].tests,
        limitMs: stages[stage - 1].limitMs,
        signal: controller.signal,
        waiting: (n) => socket.emit("judging", submission, 0, n),
        notify: (i) => socket.emit("judging", submission, i),
      });
      if (controller.signal.aborted || !allowed(stage) || !socket.connected)
        return ack({ error: "채점이 중단됐어요." });
      const score = results.filter((r) => r.pass).length * 20;
      const inserted = db
        .prepare(
          "INSERT OR IGNORE INTO attempts(id,submission,score,stamp,stage,bytes,ms,code) VALUES(?,?,?,?,?,?,?,?)",
        )
        .run(
          id,
          submission,
          score,
          Date.now(),
          stage,
          Buffer.byteLength(code),
          Math.max(...results.map((r) => r.ms || 0)),
          code,
        );
      if (!inserted.changes) return ack({ error: "이미 처리한 제출입니다." });
      refresh(id);
      socket.to("stats" + stage).emit("stats", stage, records.all(stage));
      board();
      ack({ results });
    } catch {
      ack({
        error: controller.signal.aborted
          ? "채점을 중단했어요."
          : /\b(?:numpy|cv2)\b/.test(data.code)
            ? "NumPy·OpenCV 채점 환경을 확인할 수 없어요. 강사에게 알려 주세요. 점수는 기록되지 않았어요."
            : "채점을 완료하지 못했어요. 다시 제출해 주세요.",
      });
    } finally {
      controllers.delete(controller);
      pending = null;
    }
  });
  socket.on("disconnect", () => {
    if (socket.data.request) {
      clearRequest(socket);
      board();
    }
    pending?.abort();
    if (live()) {
      online.delete(id);
      board();
    }
  });
});
server.listen(
  Number(process.env.PORT || 4173),
  process.env.HOST || "127.0.0.1",
  async () => {
    if (!managed) return console.log("AC ready", server.address().port);
    const address =
      "http://" + server.address().address + ":" + server.address().port;
    const qr = await QRCode.toBuffer(address, { width: 256, margin: 2 });
    console.log(
      ["READY", pin, password, qr.toString("base64"), address].join("|"),
    );
    board();
    const stdin = createInterface({ input: process.stdin });
    let stopping = false;
    const shutdown = async () => {
      if (stopping) return;
      stopping = true;
      for (const c of controllers) c.abort();
      autoBackup();
      await closeNumpy();
      db.close();
      process.exit(0);
    };
    stdin.on("close", shutdown);
    stdin.on("line", (command) => {
      if (command === "stop") shutdown();
      if (command === "csv") {
        try {
          const rows = db
            .prepare(
              "SELECT u.name,u.team,a.stage,a.score,a.bytes,a.ms,a.stamp FROM users u LEFT JOIN attempts a ON u.id=a.id AND a.stage IN (SELECT value FROM json_each(?)) WHERE u.present=1 ORDER BY a.stamp DESC",
            )
            .all(JSON.stringify(enabled));
          const quote = (x) =>
            '"' +
            String(x ?? "")
              .replace(/^[=+@-]/, (c) => "'" + c)
              .replaceAll('"', '""') +
            '"';
          const csv = [
            "닉네임,팀,단계,점수,바이트,실행 시간(ms),제출 시각",
            ...rows.map((r) =>
              [
                r.name,
                r.team,
                r.stage,
                r.score,
                r.bytes,
                r.ms,
                r.stamp ? new Date(r.stamp).toLocaleString("ko-KR") : "",
              ]
                .map(quote)
                .join(","),
            ),
          ].join("\r\n");
          const file = join(dir, "results-" + Date.now() + ".csv");
          writeFileSync(file, "\ufeff" + csv);
          console.log("CSV|" + file);
        } catch {
          console.log("CSVERROR");
        }
      }
    });
  },
);
