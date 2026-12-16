import { useEffect, useRef, useState } from "react";
import { FlaskConical, Plus, Play, Square, Trash2, X } from "lucide-react";

type Example = { input: string; expected: string };
type Outcome = { pass: boolean; output: string; error?: string };
type Props = {
  stage: number;
  sample: string[];
  disabled: boolean;
  getCode: () => string;
  evaluate: (code: string, input: string, expected: string) => Promise<Outcome>;
  abort: () => void;
};
export default function Practice({
  stage,
  sample,
  disabled,
  getCode,
  evaluate,
  abort,
}: Props) {
  const key = "practice:" + sessionStorage.acToken + ":" + stage;
  const modal = useRef<HTMLDialogElement>(null);
  const generation = useRef(0);
  const lastCode = useRef("");
  const [cases, setCases] = useState<Example[]>(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(key) ?? "null");
      if (
        Array.isArray(saved) &&
        saved.length &&
        saved.every(
          (c) =>
            typeof c?.input === "string" && typeof c?.expected === "string",
        )
      )
        return saved;
    } catch {}
    return [{ input: sample[0], expected: sample[1] }];
  });
  const [results, setResults] = useState<Outcome[]>([]);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState("");
  const [storageError, setStorageError] = useState(false);
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );
  function change(next: Example[]) {
    setCases(next);
    setResults([]);
    setNotice("");
    try {
      sessionStorage.setItem(key, JSON.stringify(next));
      setStorageError(false);
    } catch {
      sessionStorage.removeItem(key);
      setStorageError(true);
    }
  }
  function cancel() {
    if (!running) return;
    generation.current++;
    abort();
    setRunning(false);
    setNotice("실행을 중지했어요.");
  }
  async function run() {
    const id = ++generation.current;
    const code = (lastCode.current = getCode());
    setResults([]);
    setRunning(true);
    setNotice("");
    try {
      for (const item of cases) {
        const result = await evaluate(
          code,
          item.input,
          item.expected.trimEnd(),
        );
        if (generation.current !== id) return;
        setResults((prev) => [...prev, result]);
      }
    } catch (e) {
      if (generation.current === id) setNotice(String(e));
    } finally {
      if (generation.current === id) setRunning(false);
    }
  }
  return (
    <>
      <button
        className="practice-open"
        disabled={disabled}
        onClick={() => {
          if (lastCode.current !== getCode()) {
            setResults([]);
            setNotice("");
          }
          modal.current?.showModal();
        }}
      >
        <FlaskConical />
        테스트 케이스
      </button>
      <dialog
        className="practice"
        ref={modal}
        aria-label="내 테스트 케이스"
        onCancel={cancel}
      >
        <div className="practice-head">
          <div>
            <h2>내 테스트 케이스</h2>
            <p>
              {stage}단계 · 직접 입력한 정답과 비교해요. 제출 점수에는 반영되지
              않아요.
            </p>
          </div>
          <button
            aria-label="테스트 닫기"
            onClick={() => {
              cancel();
              modal.current?.close();
            }}
          >
            <X />
          </button>
        </div>
        <div className="practice-list">
          {cases.map((item, i) => {
            const r = results[i],
              n = i + 1;
            return (
              <section key={i}>
                <div className="case-title">
                  <b>케이스 {n}</b>
                  <span className={r ? (r.pass ? "ok" : "pink") : ""}>
                    {r
                      ? r.error
                        ? "실행 오류"
                        : r.pass
                          ? "통과"
                          : "불일치"
                      : running && i === results.length
                        ? "실행 중…"
                        : "대기"}
                  </span>
                  <button
                    aria-label={n + "번 삭제"}
                    disabled={running || cases.length === 1}
                    onClick={() => change(cases.filter((_, j) => j !== i))}
                  >
                    <Trash2 />
                  </button>
                </div>
                <div className="case-fields">
                  {(["input", "expected"] as const).map((field) => {
                    const label =
                      field === "input" ? "입력" : "기대 출력 (정답)";
                    return (
                      <label key={field}>
                        {label}
                        <textarea
                          aria-label={n + "번 " + label}
                          disabled={running}
                          spellCheck={false}
                          value={item[field]}
                          placeholder={
                            field === "input" ? "입력값" : "예상하는 출력"
                          }
                          onChange={(e) =>
                            change(
                              cases.map((c, j) =>
                                j === i ? { ...c, [field]: e.target.value } : c,
                              ),
                            )
                          }
                        />
                      </label>
                    );
                  })}
                  <div>
                    실제 출력
                    <pre className={r?.error ? "pink" : ""}>
                      {r
                        ? r.error
                          ? [r.error.trim().split("\n").at(-1), r.output]
                              .filter(Boolean)
                              .join("\n")
                          : r.output || "(출력 없음)"
                        : "—"}
                    </pre>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
        {storageError && (
          <p role="alert">
            탭에 저장할 공간이 부족해요. 새로고침하면 케이스가 사라질 수 있어요.
          </p>
        )}
        <div className="practice-actions">
          <button
            disabled={running}
            onClick={() => {
              change([...cases, { input: "", expected: "" }]);
              requestAnimationFrame(() =>
                modal.current
                  ?.querySelectorAll("textarea")
                  [cases.length * 2]?.focus(),
              );
            }}
          >
            <Plus />
            케이스 추가
          </button>
          <span role="status">
            {notice ||
              (running
                ? "실행 중 " + (results.length + 1) + " / " + cases.length
                : results.length
                  ? results.filter((r) => r.pass).length +
                    " / " +
                    cases.length +
                    " 통과"
                  : "")}
          </span>
          {running ? (
            <button onClick={cancel}>
              <Square />
              중지
            </button>
          ) : (
            <button className="primary" onClick={run}>
              <Play />
              전체 실행
            </button>
          )}
        </div>
      </dialog>
    </>
  );
}
