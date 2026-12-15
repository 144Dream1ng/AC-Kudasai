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
const db = new DatabaseSync(dir + "/room.sqlite");
db.exec(`CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS attempts(id TEXT, submission TEXT, score INTEGER, stamp INTEGER,PRIMARY KEY(id,submission));`);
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
  maxHttpBufferSize: 65536,
  allowRequest: (req, cb) =>
    cb(
      null,
      !req.headers.origin ||
        req.headers.origin === "http://" + req.headers.host ||
        req.headers.origin === "https://" + req.headers.host,
    ),
});

const studentFile = dir + "/class.txt";
if (!process.env.CLASS_PASSWORD && !existsSync(studentFile))
  writeFileSync(studentFile, String(randomInt(100000, 1000000)), {
    mode: 0o600,
  });
const pin =
  process.env.CLASS_PASSWORD || readFileSync(studentFile, "utf8").trim();
if (!pin || pin === password) throw Error("Set a separate class password");
const teams = ["A", "B", "C", "D"];
db.exec(
  "CREATE TABLE IF NOT EXISTS lesson(id INTEGER PRIMARY KEY, active INTEGER);INSERT OR IGNORE INTO lesson VALUES(1,0)",
);
for (const [table, column, type] of [
  ["users", "team", "TEXT"],
  ["attempts", "stage", "INTEGER DEFAULT 1"],
  ["attempts", "bytes", "INTEGER"],
  ["attempts", "ms", "REAL"],
]) {
  if (
    !db
      .prepare("PRAGMA table_info(" + table + ")")
      .all()
      .some((row) => row.name === column)
  )
    db.exec("ALTER TABLE " + table + " ADD COLUMN " + column + " " + type);
}
if (managed) db.exec("UPDATE lesson SET active=0 WHERE id=1");
let active = !!db.prepare("SELECT active FROM lesson WHERE id=1").get().active;
const controllers = new Set();
const online = new Map();
const roster =
  db.prepare(`SELECT u.name,u.team,u.id,count(a.score) attempts,max(a.stamp) stamp,count(distinct case when score=100 then stage end) solved
FROM users u LEFT JOIN attempts a ON a.id=u.id WHERE team IS NOT NULL GROUP BY u.id ORDER BY stamp DESC`);
const records = db.prepare(
  `SELECT u.name,u.team,a.stage,a.score,a.bytes,a.ms,a.stamp FROM attempts a JOIN users u ON a.id=u.id WHERE u.team IS NOT NULL AND stage=? ORDER BY a.stamp DESC LIMIT 200`,
);
const bests = db.prepare(
  "SELECT stage,max(score) best FROM attempts WHERE id=? GROUP BY stage",
);
function progress(id) {
  const byStage = Object.fromEntries(
    bests.all(id).map((r) => [r.stage, r.best]),
  );
  const best = stages.map((s) => byStage[s.id] ?? null);
  const next = best.findIndex((n) => n !== 100);
  return { best, limit: next === -1 ? stages.length : next + 1 };
}
function board() {
  if (managed) console.log("STATUS|" + online.size + "|" + Number(active));
  if (!io.sockets.adapter.rooms.has("teachers")) return;
  io.to("teachers").emit(
    "board",
    roster.all().map(({ id, ...row }) => ({
      ...row,
      online: online.has(id),
      best: progress(id).best,
    })),
  );
}
function refresh(id) {
  const { best, limit } = progress(id);
  io.to(id).emit("progress", {
    best,
    stages: active
      ? stages.slice(0, limit).map((s) => ({ ...s, tests: [s.tests[0]] }))
      : [],
    history: db
      .prepare(
        "SELECT stage,score,bytes,ms,stamp FROM attempts WHERE id=? ORDER BY stamp DESC LIMIT 100",
      )
      .all(id),
  });
  for (let i = 1; i <= limit; i++) {
    io.in(id).socketsJoin("stats" + i);
    if (active) io.to(id).emit("stats", i, records.all(i));
  }
}
const valid = (s) => typeof s === "string" && /^[a-f0-9-]{36}$/.test(s);
io.on("connection", (socket) => {
  const { token, teacher } = socket.handshake.auth;
  if (
    teacher === password &&
    socket.request.socket.remoteAddress === socket.request.socket.localAddress
  ) {
    socket.join("teachers");
    socket.emit("lesson", active);
    socket.emit("pin", pin);
    board();
    socket.on("switch", (value) => {
      if (typeof value !== "boolean" || value === active) return;
      db.prepare("UPDATE lesson SET active=? WHERE id=1").run(+value);
      active = value;
      board();
      if (!active) for (const controller of controllers) controller.abort();
      io.to("teachers").emit("lesson", active);
      io.to("students").emit("lesson", active);
      for (const id of online.keys()) refresh(id);
    });
    return;
  }
  if (teacher !== undefined) return socket.emit("denied");
  if (!valid(token)) return;
  const key = createHash("sha256").update(token).digest("hex");
  let id;
  function enter({ name, team }) {
    id = key;
    online.set(id, (online.get(id) || 0) + 1);
    socket.join([id, "students"]);
    socket.emit("entered", { name, team });
    socket.emit("lesson", active);
    refresh(id);
    board();
  }
  const existing = db
    .prepare("SELECT name,team FROM users WHERE id=?")
    .get(key);
  if (existing?.team) enter(existing);
  else socket.emit("guest", existing?.name || "");
  socket.on("join", (data) => {
    if (id || typeof data?.name !== "string") return;
    if (data.pin !== pin)
      return socket.emit("notice", "수업 비밀번호를 확인해 주세요.");
    const name = data.name.normalize("NFKC").trim(),
      team = data.team;
    if (!teams.includes(team) || !/^[\p{L}\p{N}_-]{1,14}$/u.test(name))
      return socket.emit(
        "notice",
        "팀을 선택하고 문자, 숫자, _ 또는 - 로 1~14자를 입력해 주세요.",
      );
    const fresh = db.prepare("SELECT name,team FROM users WHERE id=?").get(key);
    if (fresh?.team) return enter(fresh);
    if (
      !db
        .prepare(
          "INSERT OR IGNORE INTO users(id,name,team) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET team=excluded.team",
        )
        .run(key, name, team).changes
    )
      return socket.emit("notice", "이미 사용 중인 닉네임이에요.");
    enter({ name: fresh?.name || name, team });
  });
  let pending;
  socket.on("score", (_, ack) => {
    if (typeof ack === "function") ack(false);
  });
  socket.on("cancel", () => pending?.abort());
  socket.on("submit", async (data, ack) => {
    if (typeof ack !== "function") return;
    if (
      !id ||
      !active ||
      pending ||
      !Number.isInteger(data?.stage) ||
      data.stage < 1 ||
      data.stage > progress(id).limit ||
      !valid(data.submission) ||
      typeof data.code !== "string" ||
      Buffer.byteLength(data.code) > 32768 ||
      data.code.includes("\u0000")
    )
      return ack({ error: "제출 조건을 확인해 주세요." });
    const controller = (pending = new AbortController());
    controllers.add(controller);
    try {
      const { stage, code, submission } = data;
      const results = await enqueue({
        id,
        code,
        tests: stages[stage - 1].tests,
        signal: controller.signal,
        notify: (i) => socket.emit("judging", submission, i),
      });
      if (controller.signal.aborted || !active || !socket.connected)
        return ack({ error: "채점이 중단됐어요." });
      const score = results.filter((r) => r.pass).length * 20;
      const inserted = db
        .prepare(
          "INSERT OR IGNORE INTO attempts(id,submission,score,stamp,stage,bytes,ms) VALUES(?,?,?,?,?,?,?)",
        )
        .run(
          id,
          submission,
          score,
          Date.now(),
          stage,
          Buffer.byteLength(code),
          Math.max(...results.map((r) => r.ms || 0)),
        );
      if (!inserted.changes) return ack({ error: "이미 처리한 제출입니다." });
      refresh(id);
      socket.to("stats" + stage).emit("stats", stage, records.all(stage));
      board();
      ack({ results });
    } catch {
      ack({ error: "채점을 완료하지 못했어요. 다시 제출해 주세요." });
    } finally {
      controllers.delete(controller);
      pending = null;
    }
  });
  socket.on("disconnect", () => {
    pending?.abort();
    if (id) {
      const n = online.get(id) - 1;
      if (n) online.set(id, n);
      else online.delete(id);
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
    const shutdown = () => {
      for (const c of controllers) c.abort();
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
              "SELECT u.name,u.team,a.stage,a.score,a.bytes,a.ms,a.stamp FROM users u LEFT JOIN attempts a ON u.id=a.id WHERE u.team IS NOT NULL ORDER BY a.stamp DESC",
            )
            .all();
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
