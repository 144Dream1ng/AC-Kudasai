import {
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
const teacher = location.pathname === "/teacher";
const uuid = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
const token = (localStorage.acToken ||= uuid());
const socket = io({
  autoConnect: false,
  auth: teacher ? { teacher: sessionStorage.teacher } : { token },
});
type Row = {
  name: string;
  best: (number | null)[];
  team: string;
  solved: number;
  attempts: number;
  online: boolean;
  stamp: number;
};

type Stage = {
  id: number;
  title: string;
  story: string;
  task: string;
  output: string;
  question: string;
  tests: string[][];
  vars: string;
};
type Attempt = {
  name: string;
  team: string;
  stage: number;
  score: number;
  stamp: number;
  ms: number | null;
  bytes: number | null;
};
type Progress = {
  best: (number | null)[];
  stages: Stage[];
  history: Attempt[];
};
const teams = ["A", "B", "C", "D"];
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
function Gate({
  msg,
  connected,
  previous,
}: {
  msg: string;
  connected: boolean;
  previous: string;
}) {
  const [name, set] = state(previous),
    [pin, setPin] = state(""),
    [team, choose] = state("");
  useEffect(() => {
    if (previous) set(previous);
  }, [previous]);
  return (
    <main className="gate">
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
              sessionStorage.teacher = name;
              socket.auth = { teacher: name };
              socket.disconnect().connect();
            } else socket.emit("join", { name, pin, team });
          }}
        >
          <h2>{teacher ? "강사 현황판" : "수업에 입장하기"}</h2>
          <p>
            {teacher
              ? "강사 전용 비밀번호를 입력해 주세요."
              : "수업에서 사용할 닉네임을 정해 주세요."}
          </p>
          <input
            readOnly={!!previous}
            autoFocus
            required
            maxLength={teacher ? 128 : 14}
            type={teacher ? "password" : "text"}
            placeholder={teacher ? "비밀번호" : "닉네임 입력"}
            value={name}
            onChange={(e) => set(e.target.value)}
          />
          {!teacher && (
            <>
              <select
                className="team-select"
                aria-label="팀 선택"
                required
                value={team}
                onChange={(e) => choose(e.target.value)}
              >
                <option value="" disabled>
                  팀 선택
                </option>
                {teams.map((t) => (
                  <option key={t} value={t}>
                    {t}팀
                  </option>
                ))}
              </select>
              <input
                type="password"
                autoComplete="off"
                placeholder="수업 비밀번호"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                required
              />
            </>
          )}
          {msg && <p className="bad">{msg}</p>}
          <button
            className="primary"
            disabled={
              !connected || !name.trim() || (!teacher && (!team || !pin))
            }
          >
            {connected ? (teacher ? "현황판 열기" : "입장하기") : "연결 중…"}
            <ArrowRight size={18} />
          </button>
          {!teacher && (
            <a href="/teacher">
              <LockKeyhole size={13} /> 강사 입장
            </a>
          )}
        </form>
      </article>
    </main>
  );
}
function Board({
  rows,
  active,
  pin,
}: {
  rows: Row[];
  active: boolean;
  pin: string;
}) {
  const [qr, set] = state("");
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  return (
    <main className="board">
      <section className="row">
        <h1>수업 현황판</h1>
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
      <article className="control">
        <div>
          <small>수업 비밀번호</small>
          <strong>{pin}</strong>
        </div>
        <div className="teams">
          {teams.map((t) => (
            <span key={t}>
              {t}팀　{rows.filter((r) => r.online && r.team === t).length}명
            </span>
          ))}
        </div>
        <button
          className="primary"
          onClick={() => {
            if (
              !active ||
              confirm("전체 학생이 대기실로 돌아가요. 진행 기록은 유지돼요.")
            )
              socket.emit("switch", !active);
          }}
        >
          {active ? "수업 일시정지" : "수업 시작"}
        </button>
      </article>
      {qr && (
        <article className="qr">
          <img src={qr} />
          <p>{location.origin}</p>
          {local && (
            <p>로컬 미리보기용 주소예요. 다른 기기에서는 접속할 수 없어요.</p>
          )}
        </article>
      )}
      <div className="stats">
        {[
          ["접속 중", rows.filter((r) => r.online).length],
          ["참여 학생", rows.length],
          ["제출 완료", rows.filter((r) => r.attempts).length],
          ["전 단계 완료", rows.filter((r) => r.solved === 4).length],
        ].map(([k, n]) => (
          <article key={k}>
            {k}
            <h1>{n}명</h1>
          </article>
        ))}
      </div>
      <h3>학생별 진행 상황</h3>
      <article>
        <table>
          <thead>
            <tr>
              {[
                "닉네임",
                "접속 상태",
                "팀",
                "1단계",
                "2단계",
                "3단계",
                "4단계",
                "제출 횟수",
                "최근 제출",
              ].map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name}>
                <td>{r.name}</td>
                <td className={r.online ? "ok" : ""}>
                  {r.online ? "접속 중" : "오프라인"}
                </td>
                <td>{r.team}팀</td>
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
            <Users /> 학생들의 입장을 기다리고 있어요.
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
}: {
  best: number | null;
  stage: Stage;
  showStats: () => void;
}) {
  return (
    <aside>
      <div className="strip">
        <BookOpen />
        문제 설명
        <button className="chart" onClick={showStats}>
          <ChartNoAxesColumn />
          제출 통계
        </button>
        <span className="spacer" />
        <small>
          최고 점수　<b>{best === null ? "—" : best + " / 100"}</b>
        </small>
      </div>
      <div className="scroll">
        <div className="banner">
          <div className="tag">
            #100{stage.id}　 /　 STAGE 0{stage.id}
          </div>
          <h1>{stage.title}</h1>
          <small>시간 제한 2초　·　100점</small>
        </div>
        <h3>문제</h3>
        <p>{stage.story}</p>
        <p>{stage.task}</p>
        <h3>입력</h3>
        <p>
          {stage.vars === "N"
            ? "첫 줄에 정수 N이 주어집니다."
            : "첫 줄에 두 정수 N과 K가 공백으로 구분되어 주어집니다."}
          <br />
          <code>1 ≤ {stage.vars} ≤ 1,000,000</code>
        </p>
        <h3>출력</h3>
        <p>{stage.output}</p>
        <h3>예제 1</h3>
        <div className="examples">
          <CopyBox label="입력" value={stage.tests[0][0]} />
          <CopyBox label="출력" value={stage.tests[0][1]} />
        </div>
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
function Statistics({ list, name }: { list: Attempt[]; name: string }) {
  const [sort, order] = state<"stamp" | "ms" | "bytes">("stamp"),
    [ac, filter] = state(false);
  const rows = list
    .filter((r) => !ac || r.score === 100)
    .sort((a, b) =>
      sort === "stamp"
        ? b.stamp - a.stamp
        : (a[sort] ?? Infinity) - (b[sort] ?? Infinity),
    );
  return (
    <>
      <div className="filters">
        <label>
          <input
            type="checkbox"
            checked={ac}
            onChange={(e) => filter(e.target.checked)}
          />{" "}
          정답만
        </label>
        <select
          aria-label="통계 정렬"
          value={sort}
          onChange={(e) => order(e.target.value as typeof sort)}
        >
          <option value="stamp">최신순</option>
          <option value="bytes">짧은 코드순</option>
          <option value="ms">빠른 실행순</option>
        </select>
      </div>
      <p className="hint">
        최근 200건 · UTF-8 코드 크기 · 5개 테스트 중 가장 긴 실행 시간입니다.
        서버에서 채점하며 이전 기록에는 학생 PC 측정값이 포함될 수 있어요.
      </p>
      {rows.length ? (
        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                {[
                  "닉네임",
                  "팀",
                  "점수",
                  "코드 크기",
                  "실행 시간",
                  "제출 시각",
                ].map((v) => (
                  <th key={v}>{v}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((v, i) => (
                <tr key={i} className={v.name === name ? "mine" : ""}>
                  <td>
                    {v.name}
                    {v.name === name ? " (나)" : ""}
                  </td>
                  <td>{v.team}</td>
                  <td className={v.score === 100 ? "ok" : ""}>{v.score}</td>
                  <td>{bytes(v.bytes)}</td>
                  <td>{ms(v.ms)}</td>
                  <td>{new Date(v.stamp).toLocaleTimeString("ko-KR")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="empty">표시할 제출이 없어요.</p>
      )}
    </>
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
function boot() {
  const w = (worker = new Worker("/runner.js"));
  ready = new Promise<void>((resolve, reject) => {
    const fail = () => {
      w.terminate();
      if (worker === w) worker = undefined;
      reject(Error("파이썬을 불러오지 못했어요. 다시 실행해 주세요."));
    };
    const timer = setTimeout(fail, 45000);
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
): Promise<Result> {
  if (!worker) boot();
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
    const timer = setTimeout(() => kill("시간 초과 · 2초"), 2000);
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
}: {
  stage: Stage;
  best: number | null;
  stats: Attempt[];
  history: Attempt[];
  name: string;
  go: (n: number) => void;
  unlocked: boolean;
}) {
  const samples = stage.tests,
    key = "code" + (1000 + stage.id);
  const starter =
    stage.vars === "N"
      ? "N = int(input())\n"
      : "N, K = map(int, input().split())\n";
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
    [loaded, load] = state(false);
  const running = useRef(0);
  useEffect(() => {
    let alive = true;
    if (!worker) boot();
    (async () => {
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
      const ed = (editor.current = m.editor.create(ref.current!, {
        value: localStorage[key] ?? starter,
        language: "python",
        theme: "concert",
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
      ed.onDidChangeModelContent(() => {
        localStorage[key] = ed.getValue();
      });
      load(true);
    })();
    return () => {
      alive = false;
      running.current++;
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
        const result = await evaluate(code, input, "");
        if (id === running.current)
          print(result.error || result.output || "(출력 없음)");
        return;
      }
      if (!socket.connected) throw Error("서버에 연결한 뒤 제출해 주세요.");
      if (new TextEncoder().encode(code).length > 32768)
        throw Error("제출 한도는 32 KiB예요.");
      const submission = uuid();
      const notify = (ref: string, i: number) => {
        if (submission === ref && id === running.current)
          status("서버 채점 중 " + i + " / 5");
      };
      status("서버 채점 대기 중…");
      socket.on("judging", notify);
      try {
        const reply = await socket
          .timeout(120000)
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
        print(String(e));
      }
    } finally {
      if (id === running.current) status("");
    }
  }
  const first = results.findIndex((r) => !r.pass),
    score = results.filter((r) => r.pass).length * 20;
  return (
    <main
      className="workspace"
      style={{ "--left": width + "%" } as React.CSSProperties}
    >
      <Problem stage={stage} best={best} showStats={() => show("제출 통계")} />
      <div
        className="grip"
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            const box = e.currentTarget.parentElement!.getBoundingClientRect();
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
          <small>Python 3</small>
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
                editor.current?.setValue(starter);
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
                #100{stage.id}　 {stage.title}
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
          {tab === "제출 통계" ? (
            <Statistics list={stats} name={name} />
          ) : (
            <>
              <div className="verdict">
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
                    <button onClick={() => show("제출 통계")}>
                      <ChartNoAxesColumn />
                      통계 보기
                    </button>
                    {score === 100 && stage.id < 4 ? (
                      <button
                        className="primary"
                        disabled={!unlocked}
                        onClick={() => go(stage.id + 1)}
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
          )}
        </dialog>
        <dialog ref={dialog}>
          <div className="row">
            <b>이 단계의 제출 기록</b>
            <span className="spacer" />
            <button onClick={() => dialog.current?.close()}>닫기</button>
          </div>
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
                    <td>{item.score} / 100</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="empty">아직 제출한 기록이 없어요.</p>
          )}
        </dialog>
        <div className="dock">
          <button onClick={() => expand(!open)}>
            <Terminal /> 실행 콘솔 {open ? <ChevronDown /> : <ChevronUp />}
          </button>
          <span className="spacer" />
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
                  예제 불러오기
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
            <Check /> 자동 저장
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
  );
}
function App() {
  const [user, set] = state(""),
    [team, setTeam] = state(""),
    [previous, remember] = state(""),
    [active, start] = state(false),
    [pin, savePin] = state(""),
    [rows, update] = state<Row[] | null>(null),
    [msg, warn] = state(""),
    [connected, connect] = state(false),
    [progress, save] = state<Progress>({ best: [], stages: [], history: [] }),
    [stats, report] = state<Record<number, Attempt[]>>({}),
    [current, choose] = state(Number(localStorage.currentStage) || 1),
    [expanded, toggle] = state(innerWidth > 1100);
  useEffect(() => {
    socket
      .on("connect", () => connect(true))
      .on("disconnect", () => connect(false));
    socket.on("guest", remember).on("entered", (u) => {
      set(u.name);
      setTeam(u.team);
    });
    socket.on("progress", (p: Progress) => {
      save(p);
    });
    socket.on("stats", (n: number, list: Attempt[]) =>
      report((prev) => ({ ...prev, [n]: list })),
    );
    socket
      .on("lesson", start)
      .on("pin", savePin)
      .on("board", update)
      .on("denied", () => warn("비밀번호를 확인해 주세요."))
      .on("notice", warn);
    socket.connect();
  }, []);
  function go(n: number) {
    choose(n);
    localStorage.currentStage = String(n);
    if (innerWidth < 1100) toggle(false);
  }
  if (!rows && !user)
    return <Gate previous={previous} msg={msg} connected={connected} />;
  const { best, stages, history } = progress,
    stage = stages[current - 1] || stages[0];
  return (
    <>
      <header>
        <Logo />
        <span className="sep" />
        학생 강사 2026
        <span className="spacer" />
        <small className={connected ? "ok" : "bad"}>
          <Radio />
          {connected ? "연결됨" : "재연결 중"}
        </small>
        <b>{user ? team + "팀 · " + user : "강사"}</b>
      </header>
      {rows ? (
        <Board rows={rows} active={active} pin={pin} />
      ) : !active || !stage ? (
        <main className="waiting">
          <article>
            <div className="poster">
              <div className="tag">★　LIVE PASS</div>
              <h2>
                {team}팀　{user}
              </h2>
            </div>
            <section>
              <Clock3 />
              <h2>{connected ? "수업 시작 대기 중" : "다시 연결하는 중"}</h2>
              <p>강사가 수업을 시작하면 자동으로 문제가 열려요.</p>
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
                  학습 진행률　{best.filter((b) => b === 100).length} / 4
                </small>
                <progress
                  max={4}
                  value={best.filter((b) => b === 100).length}
                />
              </div>
            )}
            {best.map((v, i) => (
              <button
                key={i}
                disabled={!stages[i]}
                aria-label={i + 1 + "단계"}
                aria-current={stage.id === i + 1 ? "step" : undefined}
                className={"step " + (v === 100 ? "done" : "")}
                onClick={() => go(i + 1)}
              >
                <span>
                  {v === 100 ? <CheckCircle2 /> : !stages[i] ? <Lock /> : i + 1}
                </span>
                {expanded && (
                  <div>
                    <small>
                      STEP 0{i + 1}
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
            best={best[stage.id - 1]}
            go={go}
            name={user}
            stats={stats[stage.id] || []}
            history={history.filter((h) => h.stage === stage.id)}
            unlocked={!!stages[stage.id]}
          />
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
