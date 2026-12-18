import Markdown from "react-markdown";
import gfm from "remark-gfm";
import math from "remark-math";
import katex from "rehype-katex";
import "katex/dist/katex.min.css";
import { stageCount, stageNumbers, stageLabel, stageCode } from "./stageLabels";
import { Analysis, Backups, Encore, type Report } from "./Encore";
import ProblemSelection, { type Selection } from "./ProblemSelection";
import Practice from "./Practice";
import Roster from "./Roster";
import Rankings from "./Rankings";
import {
  Sun,
  Moon,
  PanelLeft,
  Lock,
  ChevronRight,
  ChartNoAxesColumn,
  Clock3,
  Flag,
  X,
  CheckCircle2,
} from "lucide-react";
import "./lesson.css";
import React, { useEffect, useState as state, useRef } from "react";
import { createRoot } from "react-dom/client";
import { io } from "socket.io-client";
import QRCode from "qrcode";
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  GripVertical,
  Play,
  Send,
  RotateCcw,
  Square,
  Terminal,
  Users,
  Radio,
  BookOpen,
  LockKeyhole,
  Minus,
  Plus,
  Lightbulb,
  CodeXml,
} from "lucide-react";
import "@fontsource-variable/noto-sans-kr";
import "./ui.css";
import "./classroom.css";
import "./theme.css";
const isLight = () => document.documentElement.dataset.theme === "light";
let applyEditorTheme: (() => void) | undefined;
function ThemeButton() {
  const [light, setLight] = state(isLight);
  const title = light ? "다크 모드" : "화이트 모드";
  return (
    <button
      type="button"
      className="theme-switch"
      title={title}
      aria-label={title}
      onClick={() => {
        const theme = light ? "dark" : "light";
        document.documentElement.dataset.theme = theme;
        try {
          localStorage.setItem("ac-theme", theme);
        } catch {}
        setLight(!light);
        applyEditorTheme?.();
      }}
    >
      {light ? <Moon /> : <Sun />}
      <span>{title}</span>
    </button>
  );
}
const teacher = location.pathname === "/teacher";
const uuid = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
const token = sessionStorage.acToken || "";
const socket = io({
  autoConnect: false,
  auth: teacher ? { teacher: sessionStorage.teacher } : { token },
});
type Team = {
  id: string;
  name: string;
};
export type Row = {
  request?: string;
  counts: { stage: number; n: number; success: number | null }[];
  id: string;
  num: number;
  started: number | null;
  name: string;
  best: (number | null)[];
  team: string;
  solved: number;
  attempts: number;
  online: boolean;
  stamp: number;
};

type Stage = {
  markdown?: string;
  limitMs: number;
  id: number;
  title: string;
  story: string;
  task: string;
  output: string;
  question: string;
  tests: string[][];
  vars: string;
  inputDescription?: string;
  limits?: string[];
  extraSamples?: string[][];
  explanations?: string[];
};
type Attempt = {
  id: string;
  submission: string;
  name: string;
  team: string;
  stage: number;
  score: number;
  stamp: number;
  ms: number;
  bytes: number;
};
type Progress = {
  enabled: number[];
  best: (number | null)[];
  stages: Stage[];
  history: Attempt[];
};

const ms = (value: number | null) =>
  value === null ? "—" : value.toFixed(2) + " ms";
const bytes = (value: number | null) =>
  value === null ? "—" : value.toLocaleString() + " B";
function Logo() {
  return (
    <strong className="logo">
      <i>AC</i>ください<span>！</span>
    </strong>
  );
}
const ask = (event: string, q: unknown) =>
  socket.timeout(10000).emitWithAck(event, q);
function Gate({
  teams,
  msg,
  connected,
}: {
  teams: Team[];
  msg: string;
  connected: boolean;
}) {
  const [team, choose] = state(""),
    [name, setName] = state(""),
    [code, pin] = state(""),
    [duplicate, setDuplicate] = state(false);
  useEffect(() => {
    const receive = () => {
      setDuplicate(true);
    };
    const clear = () => setDuplicate(false);
    socket.on("duplicate", receive).on("notice", clear);
    return () => {
      socket.off("duplicate", receive).off("notice", clear);
    };
  }, []);
  function join(resume = false) {
    socket.emit("login", { name, team, pin: code, resume });
  }
  return (
    <main className="gate">
      <ThemeButton />
      <article>
        <div className="poster">
          <div className="tag">★　STUDENT LIVE　 /　2026</div>
          <Logo />
          <p>오늘의 무대는 코드 에디터!</p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (teacher) {
              sessionStorage.teacher = code;
              socket.auth = { teacher: code };
              socket.disconnect().connect();
            } else join();
          }}
        >
          <h2>{teacher ? "강사 현황판" : "수업 입장"}</h2>
          {!teacher && (
            <>
              <p>
                {teams.length
                  ? "팀을 고르고 수업에서 사용할 닉네임을 입력하세요."
                  : "강사가 팀을 등록하면 여기에 표시돼요."}
              </p>
              <select
                className="team-select"
                required
                aria-label="팀 선택"
                value={team}
                onChange={(e) => {
                  choose(e.target.value);
                  setDuplicate(false);
                }}
              >
                <option value="">팀 선택</option>
                {teams.map((t) => (
                  <option value={t.id} key={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <input
                aria-label="닉네임"
                autoComplete="off"
                required
                maxLength={20}
                placeholder="닉네임 (최대 20자)"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setDuplicate(false);
                }}
              />
            </>
          )}
          <input
            autoComplete="off"
            type="password"
            required
            placeholder={teacher ? "강사 비밀번호" : "수업 비밀번호 4자리"}
            aria-label={teacher ? "강사 비밀번호" : "수업 비밀번호"}
            inputMode={teacher ? "text" : "numeric"}
            maxLength={teacher ? 128 : 4}
            pattern={teacher ? undefined : "[0-9]{4}"}
            value={code}
            onChange={(e) => {
              pin(teacher ? e.target.value : e.target.value.replace(/\D/g, ""));
              setDuplicate(false);
            }}
          />
          {msg && (
            <p role="status" className="bad">
              {msg}
            </p>
          )}
          {duplicate && (
            <button
              type="button"
              className="resume-btn"
              disabled={!connected}
              onClick={() => join(true)}
            >
              재입장 요청
            </button>
          )}
          <button
            className="primary"
            disabled={
              !connected || !code || (!teacher && (!team || !name.trim() || code.length !== 4))
            }
          >
            {connected ? (teacher ? "현황판 열기" : "입장하기") : "연결 중…"}
            <ArrowRight />
          </button>
          {!teacher && (
            <a href="/teacher">
              <LockKeyhole />
              강사 입장
            </a>
          )}
        </form>
      </article>
    </main>
  );
}
function Review({ student, close }: { student: Row; close: () => void }) {
  const [stage, choose] = state(1),
    [data, update] = state<{
      draft?: { code: string; stamp: number };
      history: Attempt[];
    }>({ history: [] }),
    [src, set] = state<string | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () =>
      ask("inspect", { id: student.id, stage })
        .then((r) => {
          if (alive) update(r);
        })
        .catch(() => {});
    load();
    const timer = setInterval(load, 2000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [stage, student.id]);
  return (
    <article className="review">
      <div className="row">
        <h2>
          {student.team} · {student.name}
        </h2>
        <span className="spacer" />
        <button onClick={close}>닫기</button>
      </div>
      <div className="row">
        {stageNumbers.map((n) => (
          <button
            key={n}
            className={stage === n ? "primary" : ""}
            onClick={() => {
              choose(n);
              set(null);
              update({ history: [] });
            }}
          >
            {stageLabel(n)}
          </button>
        ))}
      </div>
      <h3>{src === null ? "현재 작성 코드" : "제출 당시 코드"}</h3>
      <pre>{src ?? data.draft?.code ?? "아직 저장한 코드가 없어요."}</pre>
      <button onClick={() => set(null)}>최신 초안 보기</button>
      <h3>제출 기록</h3>
      {data.history.map((h) => (
        <button
          key={h.submission}
          onClick={async () =>
            set(
              await ask("source", { id: student.id, submission: h.submission }),
            )
          }
        >
          {new Date(h.stamp).toLocaleString("ko-KR")} · {h.score}점
        </button>
      ))}
    </article>
  );
}
function Board({
  selection,
  result,
  files,
  connected,
  rows,
  teams,
  active,
  pin,
}: {
  selection: Selection;
  result: Report | null;
  files: string[];
  connected: boolean;
  rows: Row[];
  teams: Team[];
  active: boolean;
  pin: string;
}) {
  const { enabled } = selection;
  const [picking, pick] = state(false),
    [editing, edit] = state(false),
    [reveal, toggle] = state(false),
    [student, review] = state<Row | null>(null);
  async function respond(r: Row, accept: boolean) {
    if (
      accept &&
      !confirm(
        r.team +
          " · " +
          r.name +
          " 본인임을 확인했나요? 기존 코드와 제출 기록을 이 기기에서 이어서 사용합니다.",
      )
    )
      return;
    try {
      const error = await ask("admit", { key: r.request, accept });
      if (error) alert(error);
    } catch {
      alert("응답을 확인할 수 없어요. 연결을 확인하세요.");
    }
  }
  const [qr, set] = state("");
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  return (
    <main className="board">
      <section className="row">
        <h1>수업 현황판</h1>
        <button disabled={!!result || !selection.problems.length} aria-expanded={picking}
          onClick={() => pick(!picking)}>
          문제 관리 · {enabled.length}/{selection.problems.length}
        </button>
        <button
          disabled={!!result}
          className="primary"
          onClick={() => {
            toggle(false);
            edit(!editing);
          }}
        >
          {editing ? "현황판으로" : "팀 관리"}
        </button>
        <button
          onClick={async () =>
            set(
              qr
                ? ""
                : await QRCode.toDataURL(location.origin, {
                    margin: 2,
                    width: 190,
                  }),
            )
          }
        >
          입장 QR
        </button>
        <button
          onClick={() => {
            delete sessionStorage.teacher;
            location.reload();
          }}
        >
          로그아웃
        </button>
      </section>
      {picking && !result && (
        <ProblemSelection key={enabled.join()} selection={selection} connected={connected}
          apply={ids => ask("setSelection", { ids, previous: enabled })} />
      )}
      <article className="control">
        <div>
          <small>수업 비밀번호</small>
          <button onClick={() => toggle(!reveal)}>
            <strong>{reveal ? pin : "••••"}</strong>
            {reveal ? "숨김" : "보기"}
          </button>
        </div>
        <div className="teams">
          {teams.map((t) => (
            <span key={t.id}>
              {t.name} · 접속{" "}
              {rows.filter((r) => r.online && r.team === t.name).length}명
            </span>
          ))}
        </div>
        {!result && (
          <button
            disabled={!connected}
            className="primary"
            onClick={() => {
              if (!active || confirm("수업을 일시정지할까요?"))
                socket.emit("pause", active);
            }}
          >
            {active ? "수업 일시정지" : "수업 재개"}
          </button>
        )}
        <button
          disabled={!connected}
          className="finish"
          onClick={() => {
            if (
              confirm(
                result
                  ? "종료를 취소하고 이전 수업 상태로 돌아갈까요?"
                  : "진행 중인 채점을 중단하고 학생들에게 결과를 공개할까요?",
              )
            )
              socket.emit("finish", !result);
          }}
        >
          {result ? "종료 취소" : "수업 종료"}
        </button>
      </article>
      <Backups
        files={files}
        canRestore={connected && (!active || !!result)}
        run={(name) => ask("backup", name)}
      />
      {result && <Encore result={result} />}
      {qr && (
        <article className="qr">
          <img src={qr} />
          <p>{location.origin}</p>
          {local && (
            <p>로컬 미리보기용 주소예요. 다른 기기에서는 접속할 수 없어요.</p>
          )}
        </article>
      )}
      {rows
        .filter((r) => r.request)
        .map((r) => (
          <article className="rejoin row" key={r.id}>
            <strong>재입장 요청</strong> {r.team} · {r.name} · {r.num}번{" "}
            <span className="spacer" />
            <button disabled={!connected} onClick={() => respond(r, false)}>
              거절
            </button>
            <button
              disabled={!connected}
              className="primary"
              onClick={() => respond(r, true)}
            >
              재입장 승인
            </button>
          </article>
        ))}
      {editing && (
        <Roster
          teams={teams}
          counts={
            new Map(
              teams.map((t) => [
                t.id,
                rows.filter((r) => r.team === t.name).length,
              ]),
            )
          }
          save={(next) => ask("roster", next)}
        />
      )}
      {student && (
        <Review key={student.id} student={student} close={() => review(null)} />
      )}
      <div className="stats">
        {[
          ["접속 중", rows.filter((r) => r.online).length],
          ["등록 학생", rows.length],
          ["제출 완료", rows.filter((r) => r.attempts).length],
          ["전 단계 완료", rows.filter((r) => enabled.length > 0 && r.solved === enabled.length).length],
        ].map(([k, n]) => (
          <article key={k}>
            {k}
            <h1>{n}명</h1>
          </article>
        ))}
      </div>
      <Analysis
        enabled={enabled}
        rows={rows}
        active={active && !result}
        inspect={(r) => {
          review(r);
          requestAnimationFrame(() =>
            document.querySelector(".review")?.scrollIntoView(),
          );
        }}
      />
      <h3>학생별 진행 상황</h3>
      <article>
        <table>
          <thead>
            <tr>
              {[
                "닉네임",
                "접속 상태",
                "팀",
                ...enabled.map(stageLabel),
                "제출 횟수",
                "최근 제출",
              ].map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <button
                    className="chart"
                    onClick={() => {
                      review(r);
                      setTimeout(
                        () =>
                          document.querySelector(".review")?.scrollIntoView(),
                        50,
                      );
                    }}
                  >
                    {r.name} · {r.num}번
                  </button>
                </td>
                <td className={r.online ? "ok" : ""}>
                  {r.online
                    ? result
                      ? "종료"
                      : !active
                        ? "일시정지"
                        : enabled.length > 0 && r.solved === enabled.length
                          ? "완료"
                          : r.started
                            ? "풀이 중"
                            : "대기 중"
                    : "오프라인"}
                </td>
                <td>{r.team}</td>
                {r.best.map((n, i) => (
                  <td key={i} className={n === 100 ? "ok" : ""}>
                    {n ?? "—"}
                  </td>
                ))}
                <td>{r.attempts}</td>
                <td>
                  {r.stamp ? new Date(r.stamp).toLocaleTimeString() : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && (
          <p className="empty">
            <Users />{" "}
            {teams.length
              ? "학생이 입장하면 여기에 표시돼요."
              : "팀 관리에서 팀을 먼저 등록하세요."}
          </p>
        )}
      </article>
    </main>
  );
}
function CopyBox({ label, value }: { label: string; value: string }) {
  const [done, set] = state(false);
  return (
    <div className="box">
      <div className="row">
        {label}
        <button
          title="복사"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              set(true);
              setTimeout(() => set(false), 1300);
            } catch {
              prompt("복사할 내용", value);
            }
          }}
        >
          {done ? <Check /> : <Copy />}
        </button>
      </div>
      <code>{value}</code>
    </div>
  );
}
function Problem({
  best,
  stage,
  showStats,
  loadSample,
}: {
  loadSample: (input: string) => void;
  best: number | null;
  stage: Stage;
  showStats: (tab: "status" | "stats") => void;
}) {
  return (
    <aside>
      <div className="strip">
        <BookOpen />
        문제 설명
        <button onClick={() => showStats("status")}>제출 현황</button>
        <button className="chart" onClick={() => showStats("stats")}>
          <ChartNoAxesColumn />
          통계
        </button>
        <span className="spacer" />
        <small>
          최고 점수　<b>{best === null ? "—" : best + " / 100"}</b>
        </small>
      </div>
      <div className="scroll statement">
        <div className="banner">
          <div className="tag">
            #{1000 + stage.id}　 /　 STAGE {stageCode(stage.id)}
          </div>
          <h1>{stage.title}</h1>
          <small>시간 제한 {stage.limitMs / 1000}초　·　100점</small>
        </div>
        {stage.markdown ? (
          <div className="full-problem">
            <Markdown remarkPlugins={[[gfm, {singleTilde: false}], math]} rehypePlugins={[katex]}>{stage.markdown}</Markdown>
          </div>
        ) : <>
        <h3>문제</h3>
        <p>{stage.story}</p>
        <p>{stage.task}</p>
        <h3>입력</h3>
        {stage.inputDescription ? (
          <>
            <p>{stage.inputDescription}</p>
            <ul>
              {stage.limits?.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </>
        ) : (
          <p>
            {stage.vars === "N"
              ? "첫 줄에 정수 N이 주어집니다."
              : "첫 줄에 두 정수 N과 K가 공백으로 구분되어 주어집니다."}
            <br />
            <code>1 ≤ {stage.vars} ≤ 1,000,000</code>
          </p>
        )}
        <h3>출력</h3>
        <p>{stage.output}</p>
        </>}
        {[stage.tests[0], ...(stage.extraSamples ?? [])].map(
          ([input, output], i) => (
            <section key={i}>
              <h3>예제 {i + 1}</h3>
              <div className="examples">
                <CopyBox label="입력" value={input} />
                <CopyBox label="출력" value={output} />
              </div>
              {stage.extraSamples && (
                <button
                  className="sample-load"
                  onClick={() => loadSample(input)}
                >
                  예제 {i + 1} 불러오기
                </button>
              )}
              {stage.explanations?.[i] && (stage.markdown ? <div className="full-problem"><Markdown remarkPlugins={[[gfm, {singleTilde: false}], math]} rehypePlugins={[katex]}>{stage.explanations[i]}</Markdown></div> : <p>{stage.explanations[i]}</p>)}
            </section>
          ),
        )}
        <details>
          <summary>
            <Lightbulb />
            발표를 위한 질문
          </summary>
          <p>{stage.question}</p>
        </details>
      </div>
    </aside>
  );
}
type Result = {
  input?: string;
  expected?: string;
  kind?: string;
  ms: number;
  output: string;
  error?: string;
  pass: boolean;
};
let worker: Worker | undefined;
let ready: Promise<void>;
let hasCV = false;
function boot(cv = false) {
  hasCV = cv;
  const w = (worker = new Worker("/runner.js", {name: cv ? "opencv" : "numpy"}));
  ready = new Promise<void>((resolve, reject) => {
    const fail = () => {
      w.terminate();
      if (worker === w) worker = undefined;
      reject(Error("파이썬을 불러오지 못했어요. 다시 실행해 주세요."));
    };
    const timer = setTimeout(fail, cv ? 90000 : 45000);
    w.onerror = () => {
      clearTimeout(timer);
      fail();
    };
    w.onmessage = (e) => {
      clearTimeout(timer);
      if (e.data.ready) resolve();
      else fail();
    };
  });
  ready.catch(() => {});
}
async function evaluate(
  code: string,
  input: string,
  expected: string,
  limitMs: number,
): Promise<Result> {
  const needsCV = /\bcv2\b/.test(code);
  if (!worker || (needsCV && !hasCV)) {
    worker?.terminate();
    boot(needsCV);
  }
  const w = worker!;
  await ready;
  if (worker !== w) throw Error("실행을 중지했어요.");
  const start = performance.now();
  return new Promise((resolve) => {
    const finish = (output: string, error?: string, elapsed?: number) => {
      clearTimeout(timer);
      resolve({
        ms: elapsed ?? performance.now() - start,
        output,
        error,
        pass: !error && output === expected,
      });
    };
    const kill = (error: string) => {
      w.terminate();
      if (worker === w) worker = undefined;
      finish("", error);
    };
    const timer = setTimeout(() => kill("시간 초과 · " + limitMs / 1000 + "초"), limitMs);
    w.onerror = () => kill("실행 오류");
    w.onmessage = (e) =>
      finish(String(e.data.output ?? ""), e.data.error, e.data.elapsed);
    w.postMessage({ code, input });
  });
}

function Workspace({
  stage,
  best,
  stats,
  history,
  name,
  go,
  unlocked,
  nextId,
}: {
  stage: Stage;
  best: number | null;
  stats: Attempt[];
  history: Attempt[];
  name: string;
  go: (n: number) => void;
  unlocked: boolean;
  nextId?: number;
}) {
  const samples = stage.tests;
  const [page, view] = state<"stats" | "status" | null>(null),
    [saved, label] = state("초안 불러오는 중"),
    [past, read] = state<string | null>(null);
  const modal = useRef<HTMLDialogElement>(null);
  const [tab, select] = state(""),
    [length, measure] = state(0);
  function show(value: string) {
    select(value);
    modal.current?.showModal();
  }
  const dialog = useRef<HTMLDialogElement>(null);
  const ref = useRef<HTMLDivElement>(null),
    editor = useRef<
      import("monaco-editor").editor.IStandaloneCodeEditor | null
    >(null);
  const [font, size] = state(15),
    [width, resize] = state(44),
    [input, setInput] = state(samples[0][0]),
    [busy, status] = state(""),
    [out, print] = state(""),
    [results, grade] = state<Result[]>([]),
    [open, expand] = state(true),
    [numpy, useNumpy] = state(false),
    [loaded, load] = state(false);
  const [caseNumber, setCaseNumber] = state(0);
  const running = useRef(0);
  useEffect(() => {
    const localKey = "pending:" + sessionStorage.acToken + ":" + stage.id;
    let alive = true;
    let timer: number | undefined,
      dirty = false,
      version = 0;
    function flush() {
      if (!dirty || !socket.connected || !editor.current) return;
      const v = version,
        code = editor.current.getValue();
      if (new TextEncoder().encode(code).length > 32768) {
        label("저장 한도 32 KiB 초과");
        return;
      }
      ask("draft", { stage: stage.id, code })
        .then((ok) => {
          if (ok && sessionStorage.getItem(localKey) === code)
            sessionStorage.removeItem(localKey);
          if (v !== version || !alive) return;
          dirty = !ok;
          label(ok ? "저장됨" : "저장 실패");
        })
        .catch(() => {
          if (alive) label("저장 대기 중");
        });
    }
    const interval = window.setInterval(flush, 3000);
    window.addEventListener("pagehide", flush);
    if (!worker) boot(stage.id === 10);
    (async () => {
      const draft = await ask("load", stage.id).catch(() => undefined);
      if (!alive) return;
      if (draft === undefined) {
        label("초안 로드 실패 · 새로고침");
        return;
      }
      const pending = sessionStorage.getItem(localKey);
      label(pending !== null ? "초안 복구 중" : "저장 준비");
      const [m, { default: WorkerClass }] = await Promise.all([
        import("monaco-editor/esm/vs/editor/editor.api.js"),
        import("monaco-editor/esm/vs/editor/editor.worker?worker"),
        import("monaco-editor/esm/vs/basic-languages/python/python.contribution.js"),
      ]);
      if (!alive) return;
      (self as any).MonacoEnvironment = { getWorker: () => new WorkerClass() };
      m.editor.defineTheme("concert", {
        base: "vs-dark",
        inherit: true,
        rules: [
          { token: "comment", foreground: "838099" },
          { token: "keyword", foreground: "ff92bf" },
          { token: "number", foreground: "ffc287" },
        ],
        colors: {
          "editor.background": "#14141e",
          "editor.lineHighlightBackground": "#1e1d2b",
          "editorLineNumber.foreground": "#706d86",
          "editorCursor.foreground": "#ff8bc2",
        },
      });
      applyEditorTheme = () => m.editor.setTheme(isLight() ? "vs" : "concert");
      const ed = (editor.current = m.editor.create(ref.current!, {
        value: pending ?? draft ?? "",
        language: "python",
        theme: isLight() ? "vs" : "concert",
        automaticLayout: true,
        minimap: { enabled: false },
        fontSize: font,
        lineHeight: 25,
        padding: { top: 16 },
        lineNumbersMinChars: 3,
        scrollBeyondLastLine: false,
        tabSize: 4,
        wordWrap: "on",
        fontFamily: "Consolas, monospace",
        ariaLabel: "파이썬 코드",
      }));
      const checkImports = () =>
        useNumpy(
          /\b(?:from\s+(?:numpy|cv2)\b|import\s+[^\n;#]*\b(?:numpy|cv2)\b)/.test(ed.getValue()),
        );
      checkImports();
      ed.onDidChangeModelContent(() => {
        checkImports();
        dirty = true;
        try {
          sessionStorage.setItem(localKey, ed.getValue());
        } catch {}
        version++;
        label("저장 중…");
        clearTimeout(timer);
        timer = window.setTimeout(flush, 300);
      });
      if (pending !== null) {
        dirty = true;
        flush();
      }
      load(true);
    })();
    return () => {
      flush();
      clearTimeout(timer);
      clearInterval(interval);
      window.removeEventListener("pagehide", flush);
      alive = false;
      running.current++;
      applyEditorTheme = undefined;
      editor.current?.dispose();
      worker?.terminate();
      worker = undefined;
    };
  }, []);
  function stop() {
    if (busy.includes("채점")) socket.emit("cancel");
    running.current++;
    worker?.terminate();
    worker = undefined;
    status("");
    print("실행을 중지했어요.");
  }
  async function run(submit: boolean) {
    const id = ++running.current,
      code = editor.current!.getValue();
    expand(true);
    grade([]);
    print("");
    if (submit) {
      measure(new TextEncoder().encode(code).length);
      show("채점 결과");
    }
    try {
      if (!submit) {
        status("실행 중…");
        const result = await evaluate(code, input, "", stage.limitMs);
        if (id === running.current)
          print(result.error || result.output || "(출력 없음)");
        return;
      }
      if (!socket.connected) throw Error("서버에 연결한 뒤 제출해 주세요.");
      if (new TextEncoder().encode(code).length > 32768)
        throw Error("제출 한도는 32 KiB예요.");
      const submission = uuid();
      const notify = (ref: string, i: number, position?: number) => {
        if (submission !== ref || id !== running.current) return;
        setCaseNumber(i);
        status(
          i
            ? "서버 채점 중 " + i + " / 5"
            : position
              ? "채점 대기 · " + position + "번째"
              : "채점 준비 중…",
        );
      };
      setCaseNumber(0);
      status("서버 채점 대기 중…");
      socket.on("judging", notify);
      try {
        const reply = await socket
          .timeout(Math.max(300000, 5 * stage.limitMs + 300000))
          .emitWithAck("submit", { submission, stage: stage.id, code });
        if (id !== running.current) return;
        if (reply.error) throw Error(reply.error);
        grade(reply.results);
      } finally {
        socket.off("judging", notify);
      }
    } catch (e) {
      if (id === running.current) {
        modal.current?.close();
        print(
          !socket.connected && submit
            ? "연결이 끊겼어요. 재연결 후 제출 기록을 확인하세요."
            : String(e),
        );
      }
    } finally {
      if (id === running.current) status("");
    }
  }
  const first = results.findIndex((r) => !r.pass),
    score = results.filter((r) => r.pass).length * 20;
  return (
    <>
      {page && (
        <div className="report">
          <div className="row">
            <button className="chart" onClick={() => view(null)}>
              ← 문제로 돌아가기
            </button>
            <b>
              #{1000 + stage.id}　{stage.title}
            </b>
          </div>
          <Rankings list={stats} me={name} initial={page} />
        </div>
      )}
      <main
        hidden={!!page}
        className="workspace"
        style={{ "--left": width + "%" } as React.CSSProperties}
      >
        <Problem
          stage={stage}
          best={best}
          showStats={view}
          loadSample={(value) => {
            setInput(value);
            print("");
            expand(true);
          }}
        />
        <div
          className="grip"
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              const box =
                e.currentTarget.parentElement!.getBoundingClientRect();
              resize(
                Math.min(
                  65,
                  Math.max(30, (100 * (e.clientX - box.left)) / box.width),
                ),
              );
            }
          }}
        >
          <GripVertical />
        </div>
        <section className="ide">
          <div className="strip">
            <CodeXml />
            main.py
            <span className="spacer" />
            <small title="NumPy 2.2.5 · OpenCV 4.11 · 실행, 개인 테스트, 제출 지원">
              Python 3 · NumPy · OpenCV
            </small>
            <button
              title="글자 작게"
              onClick={() => {
                size(Math.max(11, font - 1));
                editor.current?.updateOptions({
                  fontSize: Math.max(11, font - 1),
                });
              }}
            >
              <Minus />
            </button>
            {font}
            <button
              title="글자 크게"
              onClick={() => {
                size(Math.min(26, font + 1));
                editor.current?.updateOptions({
                  fontSize: Math.min(26, font + 1),
                });
              }}
            >
              <Plus />
            </button>
            <button
              title="초기화"
              onClick={() => {
                if (confirm("작성한 코드를 초기화할까요?"))
                  editor.current?.setValue("");
              }}
            >
              <RotateCcw />
            </button>
          </div>
          <div className="editor" ref={ref} />
          <dialog ref={modal} className="judge" aria-label={tab}>
            <div className="row title">
              <div>
                <small>
                  #{1000 + stage.id}　 {stage.title}
                </small>
                <h2>{tab}</h2>
              </div>
              <span className="spacer" />
              <button
                aria-label="팝업 닫기"
                onClick={() => modal.current?.close()}
              >
                <X />
              </button>
            </div>
            {
              <>
                {busy ? (
                  <section className="checking" role="status">
                    <strong>{busy}</strong>
                    <progress
                      max="5"
                      value={caseNumber ? caseNumber - 1 : undefined}
                    />
                    <p>
                      이 창을 닫아도 채점은 계속돼요. 결과는 제출 기록에서
                      확인할 수 있어요.
                    </p>
                  </section>
                ) : (
                  <>
                    <div key="done" className="verdict">
                      <div>
                        <strong className={score === 100 ? "ok" : "pink"}>
                          {busy
                            ? busy
                            : score === 100
                              ? "정답!"
                              : score
                                ? "부분 정답"
                                : "오답"}
                        </strong>
                        <p>
                          {bytes(length)}　·　최대{" "}
                          {ms(Math.max(0, ...results.map((r) => r.ms || 0)))}
                        </p>
                      </div>
                      <b>
                        {score} <small>/ 100</small>
                      </b>
                    </div>
                    <table className="cases">
                      <thead>
                        <tr>
                          <th>테스트</th>
                          <th>결과</th>
                          <th>실행 시간</th>
                          <th>점수</th>
                        </tr>
                      </thead>
                      <tbody>
                        {results.map((r, i) => (
                          <tr key={i}>
                            <td>#{i + 1}</td>
                            <td className={r.pass ? "ok" : "bad"}>{r.kind}</td>
                            <td>{ms(r.ms)}</td>
                            <td>{r.pass ? 20 : 0} / 20</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {first >= 0 && (
                      <div className="failure">
                        <h3>첫 오답 #{first + 1}</h3>
                        <div>
                          <label>
                            입력<pre>{results[first].input}</pre>
                          </label>
                          <label>
                            예상 출력<pre>{results[first].expected}</pre>
                          </label>
                          <label>
                            내 출력
                            <pre>
                              {results[first].error ||
                                results[first].output ||
                                "(출력 없음)"}
                            </pre>
                          </label>
                        </div>
                      </div>
                    )}
                  </>
                )}
                <div className="actions">
                  {busy ? (
                    <button
                      onClick={() => {
                        stop();
                        grade([]);
                        modal.current?.close();
                      }}
                    >
                      채점 중지
                    </button>
                  ) : (
                    <>
                      <button
                        onClick={() => {
                          modal.current?.close();
                          view("stats");
                        }}
                      >
                        <ChartNoAxesColumn />
                        통계 보기
                      </button>
                      {score === 100 && nextId !== undefined ? (
                        <button
                          className="primary"
                          disabled={!unlocked}
                          onClick={() => go(nextId)}
                        >
                          {unlocked ? "다음 단계" : "서버 확인 중"}
                          <ChevronRight />
                        </button>
                      ) : (
                        <button
                          className="primary"
                          onClick={() => modal.current?.close()}
                        >
                          {score === 100 ? "모든 단계 완료" : "다시 풀기"}
                        </button>
                      )}
                    </>
                  )}
                </div>
              </>
            }
          </dialog>
          <dialog ref={dialog}>
            <div className="row">
              <b>이 단계의 제출 기록</b>
              <span className="spacer" />
              <button onClick={() => dialog.current?.close()}>닫기</button>
            </div>
            {past !== null && <pre className="source-code">{past}</pre>}
            {history.length ? (
              <table>
                <thead>
                  <tr>
                    <th>제출 시각</th>
                    <th>점수</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((item, i) => (
                    <tr key={i}>
                      <td>{new Date(item.stamp).toLocaleString("ko-KR")}</td>
                      <td>
                        {item.score} / 100{" "}
                        <button
                          className="chart"
                          onClick={async () =>
                            read(
                              await ask("source", {
                                submission: item.submission,
                              }),
                            )
                          }
                        >
                          코드 보기
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="empty">아직 제출한 기록이 없어요.</p>
            )}
          </dialog>
          {numpy && (
            <div className="numpy-info">
              NumPy 제출 가능 · OpenCV(cv2) 지원 · 패키지 준비 시간은 제외해요.
            </div>
          )}
          <div className="dock">
            <button onClick={() => expand(!open)}>
              <Terminal /> 실행 콘솔 {open ? <ChevronDown /> : <ChevronUp />}
            </button>
            <span className="spacer" />
            <Practice
              stage={stage.id}
              sample={samples[0]}
              disabled={!loaded || !!busy}
              getCode={() => editor.current!.getValue()}
              evaluate={(code, input, expected) => evaluate(code, input, expected, stage.limitMs)}
              abort={() => {
                worker?.terminate();
                worker = undefined;
              }}
            />
            {results.length === 5 && (
              <button onClick={() => show("채점 결과")}>채점 결과</button>
            )}
          </div>
          {open && (
            <div className="console">
              <div className="examples">
                <label>
                  표준 입력
                  <button onClick={() => setInput(samples[0][0])}>
                    {stage.extraSamples ? "예제 1로 초기화" : "예제 불러오기"}
                  </button>
                  <textarea
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                  />
                </label>
                <label>
                  실행 결과
                  <pre>{busy || out || "실행하면 결과가 여기에 표시돼요."}</pre>
                </label>
              </div>
            </div>
          )}
          <footer>
            <small>
              <Check /> {saved} · 강사 열람 가능
            </small>
            <button
              className="history"
              onClick={() => dialog.current?.showModal()}
            >
              제출 기록
            </button>
            <span className="spacer" />
            {busy ? (
              <button onClick={stop}>
                <Square />
                중지
              </button>
            ) : (
              <>
                <button disabled={!loaded} onClick={() => run(false)}>
                  <Play />
                  실행
                </button>
                <button
                  className="primary"
                  disabled={!loaded}
                  onClick={() => run(true)}
                >
                  <Send />
                  제출
                </button>
              </>
            )}
          </footer>
        </section>
      </main>
    </>
  );
}
function clearPending() {
  for (const k of Object.keys(sessionStorage))
    if (k.startsWith("pending:") || k.startsWith("practice:"))
      sessionStorage.removeItem(k);
}
function resetClient() {
  clearPending();
  delete sessionStorage.acToken;
  delete sessionStorage.currentStage;
  location.reload();
}
function App() {
  const [user, set] = state(""),
    [team, setTeam] = state(""),
    [teams, directory] = state<Team[]>([]),
    [me, identify] = state(""),
    [result, finalize] = state<Report | null>(null),
    [files, setFiles] = state<string[]>([]),
    [backupError, setError] = state(""),
    [paused, pause] = state(false),
    [pass, enter] = state(""),
    [active, start] = state(false),
    [pin, savePin] = state(""),
    [rows, update] = state<Row[] | null>(null),
    [msg, warn] = state(""),
    [connected, connect] = state(false),
    [selection, setSelection] = state<Selection>({enabled: [], problems: []}),
    [progress, save] = state<Progress>({ enabled: [], best: [], stages: [], history: [] }),
    [stats, report] = state<Record<number, Attempt[]>>({}),
    [current, choose] = state(Number(sessionStorage.currentStage) || 1),
    [expanded, toggle] = state(innerWidth > 1100);
  useEffect(() => {
    socket
      .on("connect", () => connect(true))
      .on("disconnect", () => connect(false));
    function reset() {
      clearPending();
      delete sessionStorage.acToken;
      delete sessionStorage.currentStage;
      sessionStorage.revoked = "이전 접속이 종료되었습니다.";
      location.reload();
    }
    if (sessionStorage.revoked) {
      warn(sessionStorage.revoked);
      delete sessionStorage.revoked;
    }
    socket
      .on("directory", directory)
      .on("session", (key) => {
        sessionStorage.acToken = key;
        socket.auth = { token: key };
      })
      .on("revoked", reset)
      .on("expired", reset)
      .on("final", finalize)
      .on("backups", setFiles)
      .on("restored", () => location.reload())
      .on("backupError", setError)
      .on("paused", pause)
      .on("entered", (u) => {
        identify(u.id);
        warn("");
        pause(u.paused);
        enter("");
        set(u.name);
        setTeam(u.team);
      });
    socket.on("progress", (p: Progress) => {
      save(p);
      if (p.stages.length)
        choose(old => p.stages.some(s => s.id === old) ? old : p.stages[p.stages.length - 1].id);
    });
    socket.on("stats", (n: number, list: Attempt[]) =>
      report((prev) => ({ ...prev, [n]: list })),
    );
    socket
      .on("lesson", start)
      .on("pin", savePin)
      .on("selection", setSelection)
      .on("board", update)
      .on("denied", () => warn("비밀번호를 확인해 주세요."))
      .on("duplicate", warn)
      .on("notice", warn);
    socket.connect();
  }, []);
  useEffect(() => {
    document.querySelector('.desk nav [aria-current="step"]')?.scrollIntoView({block: "nearest"});
  }, [current, expanded, active, progress.stages.length]);
  function go(n: number) {
    choose(n);
    sessionStorage.currentStage = String(n);
    if (innerWidth < 1100) toggle(false);
  }
  if (!rows && !user)
    return <Gate teams={teams} msg={msg} connected={connected} />;
  const { best, stages, history, enabled } = progress;
  const stage = stages.find(s => s.id === current) ?? stages[stages.length - 1];
  const index = enabled.indexOf(stage?.id);
  return (
    <>
      <header>
        <Logo />
        <span className="spacer" />
        <ThemeButton />
        <small className={connected ? "ok" : "bad"}>
          <Radio />
          {connected ? "연결됨" : "재연결 중"}
        </small>
        <b>{user ? team + " · " + user : "강사"}</b>
        {user && (
          <button
            onClick={() => {
              if (socket.connected) socket.emit("logout");
              else resetClient();
            }}
          >
            로그아웃
          </button>
        )}
      </header>
      {!connected && (
        <div role="status" className="offline">
          서버에 다시 연결하고 있어요. 연결되면 초안을 동기화해요.
        </div>
      )}
      {backupError && <p role="alert">{backupError}</p>}
      {rows ? (
        <Board
          selection={selection}
          key={String(!!result)}
          connected={connected}
          result={result}
          files={files}
          teams={teams}
          rows={rows}
          active={!paused}
          pin={pin}
        />
      ) : result ? (
        <main>
          <Encore result={result} me={me} />
        </main>
      ) : !active || !stage ? (
        <main className="waiting">
          <article>
            <div className="poster">
              <div className="tag">★　LIVE PASS</div>
              <h2>
                {team}　{user}
              </h2>
            </div>
            <section>
              <Clock3 />
              <h2>
                {paused
                  ? "수업 일시정지"
                  : active && !enabled.length
                    ? "강사가 문제를 선택하고 있어요"
                    : connected
                    ? "수업 시작 대기 중"
                    : "재연결 중"}
              </h2>
              {!paused && !active && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    socket.emit("unlock", pass);
                  }}
                >
                  <p>강사가 알려 준 수업 비밀번호를 입력하세요.</p>
                  <input
                    required
                    type="password"
                    placeholder="수업 비밀번호 4자리"
                    inputMode="numeric"
                    maxLength={4}
                    pattern="[0-9]{4}"
                    value={pass}
                    onChange={(e) => enter(e.target.value.replace(/\D/g, ""))}
                  />
                  {msg && <p className="bad">{msg}</p>}
                  <button disabled={!connected || pass.length !== 4} className="primary">
                    시작하기
                  </button>
                </form>
              )}
            </section>
          </article>
        </main>
      ) : (
        <div className={"desk " + (expanded ? "wide" : "")}>
          <nav aria-label="단계 목록">
            <button
              className="switcher"
              aria-expanded={expanded}
              aria-label={expanded ? "단계 접기" : "단계 펼치기"}
              onClick={() => toggle(!expanded)}
            >
              <PanelLeft />
              {expanded && "문제 목록"}
            </button>
            {expanded && (
              <div className="progress">
                <small>
                  학습 진행률　{best.filter((b) => b === 100).length} / {enabled.length}
                </small>
                <progress
                  max={enabled.length}
                  value={best.filter((b) => b === 100).length}
                />
              </div>
            )}
            {best.map((v, i) => (
              <button
                key={enabled[i]}
                disabled={!stages[i]}
                aria-label={stageLabel(enabled[i])}
                aria-current={stage.id === enabled[i] ? "step" : undefined}
                className={"step " + (v === 100 ? "done" : "")}
                onClick={() => go(enabled[i])}
              >
                <span>
                  {v === 100 ? <CheckCircle2 /> : !stages[i] ? <Lock /> : enabled[i] === stageCount ? "ED" : enabled[i]}
                </span>
                {expanded && (
                  <div>
                    <small>
                      STEP {stageCode(enabled[i])}
                      {" · "}
                      {v === 100
                        ? "완료"
                        : !stages[i]
                          ? "잠김"
                          : v === null
                            ? "도전 가능"
                            : v + "점"}
                    </small>
                    <b>{stages[i]?.title || "이전 단계 만점 후 공개"}</b>
                  </div>
                )}
              </button>
            ))}
            {expanded && (
              <p>
                <Flag /> 각 단계에서 100점을 받으면 다음 문제가 열려요.
              </p>
            )}
          </nav>
          {expanded && (
            <button
              className="shade"
              aria-label="목록 닫기"
              onClick={() => toggle(false)}
            />
          )}
          <Workspace
            key={stage.id}
            stage={stage}
            best={best[index]}
            go={go}
            name={me}
            stats={stats[stage.id] || []}
            history={history.filter((h) => h.stage === stage.id)}
            nextId={enabled[index + 1]}
            unlocked={!!stages[index + 1]}
          />
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
