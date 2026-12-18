import { stageLabel } from "./stageLabels";
import { useState, useEffect } from "react";
import {
  Trophy,
  Medal,
  Download,
  History,
  Activity,
  HardDriveDownload,
} from "lucide-react";
import type { Row } from "./main";
type Player = Pick<
  Row,
  "name" | "id" | "team" | "num" | "best" | "attempts" | "solved"
> & { rank: number; total: number };
export type Report = {
  enabled: number[];
  players: Player[];
  teams: { name: string; average: number; size: number; rank: number }[];
  awards: { title: string; names: string[] }[];
};
function download(players: Player[], enabled: number[]) {
  const cell = (v: unknown) =>
    '"' +
    String(v ?? "")
      .replace(/^[=+@-]/, "'$&")
      .replaceAll('"', '""') +
    '"';
  const lines = [
    [
      "순위",
      "번호",
      "닉네임",
      "팀",
      "합계",
      ...enabled.map(stageLabel),
      "완료",
      "제출",
    ],
    ...players.map((p) => [
      p.rank,
      p.num,
      p.name,
      p.team,
      p.total,
      ...p.best,
      p.solved,
      p.attempts,
    ]),
  ];
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(
      ["\ufeff" + lines.map((row) => row.map(cell).join(",")).join("\r\n")],
      { type: "text/csv;charset=utf-8" },
    ),
  );
  link.download = "AC-수업결과.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
export function Encore({ result, me }: { result: Report; me?: string }) {
  const { players, teams, awards, enabled } = result;
  const mine = players.find((p) => p.id === me);
  return (
    <section className="encore">
      <article className="finale">
        <span className="eyebrow">
          <Trophy /> FINAL STAGE
        </span>
        <h1>오늘의 라이브 결과</h1>
        <p>
          {players.length
            ? "단계별 최고 점수 합산 · 동점은 공동 순위"
            : "수업이 끝났어요. 표시할 참여 기록이 없어요."}
        </p>
        <div className="podium">
          {[2, 1, 3].map((rank) => {
            const group = players.filter((p) => p.rank === rank);
            return group.length ? (
              <div key={rank} className={"place place" + rank}>
                <strong>{rank}위</strong>
                {group.map((p) => (
                  <b key={p.id}>
                    {p.name} · {p.num}번
                  </b>
                ))}
                <small>{group[0].total}점</small>
              </div>
            ) : null;
          })}
        </div>
      </article>
      {mine && (
        <article className="personal">
          <span className="eyebrow">MY RECORD</span>
          <h2>
            {mine.name} · {mine.rank}위　{mine.total} / {enabled.length * 100}점
          </h2>
          <p>
            {mine.solved}문제 완료　·　{mine.attempts}회 제출
          </p>
          <div className="meters">
            {mine.best.map((score, i) => (
              <div key={i}>
                {stageLabel(enabled[i])} <b>{score === null ? "미제출" : score + "점"}</b>
                <progress max="100" value={score ?? 0} />
              </div>
            ))}
          </div>
        </article>
      )}
      {!!teams.length && (
        <div className="highlights">
          <article>
            <h3>
              팀 순위 <small>참여 학생 평균</small>
            </h3>
            {teams.map((t) => (
              <div key={t.name}>
                <b>{t.rank}위</b> {t.name} ({t.size}명)
                <strong>{t.average.toFixed(1)}점</strong>
              </div>
            ))}
          </article>
          <article>
            <h3>특별상</h3>
            {awards.length ? (
              awards.map((a) => (
                <div key={a.title}>
                  <Medal />
                  <b>{a.title}</b>
                  <span>{a.names.join(", ")}</span>
                </div>
              ))
            ) : (
              <p>아직 정답 기록이 없어요.</p>
            )}
          </article>
        </div>
      )}
      {!me && (
        <button
          className="primary"
          disabled={!players.length}
          onClick={() => download(players, enabled)}
        >
          <Download /> 결과 CSV 저장
        </button>
      )}
    </section>
  );
}
export function Analysis({
  enabled,
  rows,
  active,
  inspect,
}: {
  enabled: number[];
  rows: Row[];
  active: boolean;
  inspect: (r: Row) => void;
}) {
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);
  const participants = rows.filter((r) => r.started);
  const waiting = participants.filter(
    (r) =>
      active &&
      r.online &&
      r.solved < enabled.length &&
      now - (r.stamp || r.started!) >= 300000,
  );
  const pct = participants.length && enabled.length
    ? Math.round(
        (100 * participants.reduce((n, r) => n + r.solved, 0)) /
          (participants.length * enabled.length),
      )
    : 0;
  return (
    <article className="analysis">
      <h3>
        <Activity /> 수업 진행률　{pct}%{" "}
        <small>시작한 {participants.length}명 기준 · 완료한 문제 비율</small>
      </h3>
      <div className="meters">
        {enabled.map((i) => {
          const submitted = participants.flatMap((r) =>
            r.counts.filter((c) => c.stage === i),
          );
          const solved = submitted.filter((c) => c.success).length;
          const rate = submitted.length
            ? Math.round((100 * solved) / submitted.length)
            : 0;
          return (
            <div key={i}>
              {stageLabel(i)} <b>{submitted.length ? rate + "%" : "미제출"}</b>
              <progress max={100} value={rate} />
              <small>
                정답 {solved} / 제출 {submitted.length}명　
                {submitted.length
                  ? " · 평균 " +
                    (
                      submitted.reduce((n, c) => n + c.n, 0) / submitted.length
                    ).toFixed(1) +
                    "회"
                  : ""}
              </small>
            </div>
          );
        })}
      </div>
      {!!waiting.length && (
        <p>
          5분 이상 제출이 없는 학생　
          {waiting.map((r) => (
            <button key={r.id} onClick={() => inspect(r)}>
              {r.name} · {r.num}번 ↗
            </button>
          ))}
        </p>
      )}
    </article>
  );
}
export function Backups({
  files,
  canRestore,
  run,
}: {
  files: string[];
  canRestore: boolean;
  run: (name: string | null) => Promise<string>;
}) {
  const [msg, set] = useState(""),
    [busy, lock] = useState(false);
  async function action(name: string | null) {
    if (
      name &&
      !confirm(
        "현재 기록을 백업한 후 선택 시점으로 되돌립니다. 학생은 다시 로그인해야 합니다. 복원할까요?",
      )
    )
      return;
    lock(true);
    try {
      set((await run(name)) || "백업을 저장했어요.");
    } catch {
      set("응답이 없어요. 백업 목록을 확인하세요.");
    } finally {
      lock(false);
    }
  }
  return (
    <details className="backups">
      <summary>
        <History /> 백업 및 복원 · {files.length}개
      </summary>
      <p>
        변경 시 5분마다 자동 저장 · 최근 자동 백업 12개 보관. 복원하려면 수업을
        일시정지하거나 종료하세요.
      </p>
      <button disabled={busy} onClick={() => action(null)}>
        <HardDriveDownload /> 지금 백업
      </button>{" "}
      <span role="status">{msg}</span>
      <div>
        {files.map((f) => (
          <div key={f}>
            {new Date(Number(f.slice(0, 13))).toLocaleString("ko-KR")}　
            {f.includes("auto")
              ? "자동"
              : f.includes("manual")
                ? "수동"
                : "복원 직전"}{" "}
            <button disabled={busy || !canRestore} onClick={() => action(f)}>
              복원
            </button>
          </div>
        ))}
      </div>
    </details>
  );
}
