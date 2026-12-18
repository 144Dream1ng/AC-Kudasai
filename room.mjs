import { mkdirSync, readdirSync, renameSync, unlinkSync } from "node:fs";
import { join } from "node:path";

export function recovery(db, dir) {
  const folder = join(dir, "backups");
  mkdirSync(folder, { recursive: true });
  db.exec(
    "CREATE TABLE IF NOT EXISTS lesson(singleton INTEGER PRIMARY KEY CHECK(singleton=1),paused INTEGER,ended INTEGER); INSERT OR IGNORE INTO lesson VALUES(1,0,0)",
  );
  db.exec("CREATE TABLE IF NOT EXISTS stage_selection(singleton INTEGER PRIMARY KEY CHECK(singleton=1), ids TEXT NOT NULL)");
  const list = () =>
    readdirSync(folder)
      .filter((n) => /^\d{13}-(auto|manual|restore)\.sqlite$/.test(n))
      .sort()
      .reverse();
  let last = -1;
  function snapshot(reason = "manual") {
    const changes = db.prepare("SELECT total_changes() n").get().n;
    if (reason === "auto" && last === changes) return;
    const file = join(folder, Date.now() + "-" + reason + ".sqlite");
    db.prepare("VACUUM INTO ?").run(file + ".part");
    renameSync(file + ".part", file);
    last = changes;
    for (const name of list()
      .filter((n) => n.endsWith("-auto.sqlite"))
      .slice(12))
      unlinkSync(join(folder, name));
  }
  function restore(name) {
    if (!list().includes(name)) throw Error("Unknown backup");
    snapshot("restore");
    db.prepare("ATTACH DATABASE ? AS saved").run(join(folder, name));
    try {
      if (db.prepare("PRAGMA saved.quick_check").get().quick_check !== "ok")
        throw Error("Invalid backup");
      db.exec("BEGIN IMMEDIATE");
      try {
        // Backups from before v2.7 have no selection and default to all stages.
        db.exec("DELETE FROM main.stage_selection");
        if (db.prepare("SELECT 1 FROM saved.sqlite_master WHERE type='table' AND name='stage_selection'").get())
          db.exec("INSERT INTO main.stage_selection SELECT * FROM saved.stage_selection");
        for (const table of ["teams", "users", "drafts", "attempts", "lesson"])
          db.exec(
            `DELETE FROM main.${table}; INSERT INTO main.${table} SELECT * FROM saved.${table}`,
          );
        db.exec(
          "UPDATE users SET session=NULL; UPDATE lesson SET paused=1; COMMIT",
        );
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    } finally {
      db.exec("DETACH DATABASE saved");
    }
  }
  return { snapshot, restore, list };
}

export function summary(rows, history, count) {
  const players = rows
    .filter((r) => r.started)
    .map(({ id, name, num, team, best, attempts, solved }) => ({
      id,
      name,
      num,
      team,
      best,
      attempts,
      solved,
      total: best.reduce((a, b) => a + (b ?? 0), 0),
    }))
    .sort((a, b) => b.total - a.total);
  const rank = (items, key) =>
    items.map((item, i) => ({
      ...item,
      rank: items.findIndex((r) => r[key] === item[key]) + 1,
    }));
  const teams = [...new Set(players.map((p) => p.team))]
    .map((name) => {
      const group = players.filter((p) => p.team === name);
      return {
        name,
        size: group.length,
        average: group.reduce((n, p) => n + p.total, 0) / group.length,
      };
    })
    .sort((a, b) => b.average - a.average);
  const wins = history.filter((r) => r.score === 100);
  const awards = [];
  function award(title, ids) {
    const names = players
      .filter((p) => ids.has(p.id))
      .map((p) => p.name + " · " + p.num + "번");
    if (names.length) awards.push({ title, names });
  }
  if (wins.length) {
    for (const [title, key] of [
      ["첫 정답상", "stamp"],
      ["최단 코드상", "bytes"],
    ]) {
      const min = wins.reduce((v, r) => Math.min(v, r[key]), Infinity);
      award(
        title,
        new Set(wins.filter((r) => r[key] === min).map((r) => r.id)),
      );
    }
    const tries = new Map(),
      done = new Set();
    let max = 0,
      ids = new Set();
    for (const r of history) {
      const k = r.id + "-" + r.stage;
      if (done.has(k)) continue;
      const n = tries.get(k) || 0;
      if (r.score === 100) {
        done.add(k);
        if (n > max) {
          max = n;
          ids.clear();
        }
        if (n && n === max) ids.add(r.id);
      } else tries.set(k, n + 1);
    }
    award("끈기상", ids);
    award(
      "올클리어상",
      new Set(players.filter((p) => p.solved === count).map((p) => p.id)),
    );
  }
  return {
    players: rank(players, "total"),
    teams: rank(teams, "average"),
    awards,
  };
}
