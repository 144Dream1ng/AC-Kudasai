import { numpySession } from "./numpy-judge.mjs";
import { fork } from "node:child_process";
const queue = [];
const clients = new Set();
let running = 0, longRunning = false, cvRunning = false;
const usesCV = job => /\bcv2\b/.test(job.code);

// Reuse compiled Wasm, never the guest VM or its file descriptors.
const idle = [];
function release(proc) {
  idle.push(proc);
  proc.idleTimer = setTimeout(() => {
    const i = idle.indexOf(proc);
    if (i !== -1) idle.splice(i, 1);
    proc.kill();
  }, 60000);
  proc.idleTimer.unref();
}
function acquire() {
  while (idle.length) {
    const p = idle.pop();
    clearTimeout(p.idleTimer);
    if (p.connected && !p.killed) return p;
  }
  return null;
}
async function checkCases({ code, tests, signal, notify }, execute) {
  const results = [];
  let failed = false;
  for (const [i, [input, expected]] of tests.entries()) {
    if (signal.aborted) throw Error("채점 취소");
    notify(i + 1);
    const { output, error, ms } = await execute(code, input, tests.length - i);
    const pass = !error && output === expected;
    const detail = !pass && !failed ? { input, expected, output, error } : {};
    results.push({
      pass,
      ms,
      kind: error?.startsWith("시간 초과")
        ? "시간 초과"
        : error
          ? "실행 오류"
          : pass
            ? "정답"
            : "오답",
      ...detail,
    });
    if (!pass) failed = true;
    if (error?.startsWith("시간 초과")) {
      while (results.length < tests.length)
        results.push({ pass: false, kind: "미실행", ms: null });
      break;
    }
  }

  return results;
}
async function grade({ code, tests, signal, notify, limitMs = 2000 }) {
  if (/\b(?:numpy|cv2)\b/.test(code)) {
    signal.throwIfAborted();
    const session = await numpySession(signal, /\bcv2\b/.test(code), limitMs);
    try {
      return await checkCases({ code, tests, signal, notify }, session.execute);
    } finally {
      await session.dispose();
    }
  }
  if (signal.aborted) throw Error("채점 취소");
  const reused = acquire();
  let completed = false;
  const proc =
    reused ||
    fork("./judge-worker.mjs", [], {
      windowsHide: true,
      silent: true,
      env: {},
      execArgv: ["--max-old-space-size=96", "--wasm-max-mem-pages=1024"],
    });
  let rejectPending;
  const abort = () => rejectPending?.(Error("채점 중단"));
  proc.on("error", abort);
  proc.on("exit", abort);
  signal.addEventListener("abort", abort, { once: true });
  function receive(timeout, request) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (request) {
          proc.kill();
          finish({ error: `시간 초과 · ${limitMs/1000}초`, output: "", ms: limitMs });
        } else abort();
      }, timeout);
      function finish(result) {
        clearTimeout(timer);
        rejectPending = null;
        resolve(result);
      }
      rejectPending = (e) => {
        clearTimeout(timer);
        rejectPending = null;
        reject(e);
      };
      proc.once("message", finish);
      if (request) proc.send(request);
    });
  }
  try {
    if (!reused) await receive(20000);
    const results = await checkCases(
      { code, tests, signal, notify },
      (code, input) => receive(limitMs, { code, input }),
    );
    completed = true;
    return results;
  } finally {
    signal.removeEventListener("abort", abort);
    proc.off("error", abort);
    proc.off("exit", abort);
    if (completed && proc.connected && !proc.killed) release(proc);
    else proc.kill();
  }
}
function drain() {
  while (queue.length && running < 3) {
    // Leave two slots available for classroom submissions during ED.
    const index = queue.findIndex(job =>
      !(longRunning && job.limitMs > 60000) && !(cvRunning && usesCV(job))
    );
    if (index === -1) break;
    const [job] = queue.splice(index, 1);
    if (job.limitMs > 60000) longRunning = true;
    if (usesCV(job)) cvRunning = true;
    job.signal.removeEventListener("abort", job.cancel);
    job.waiting?.(0);
    running++;
    grade(job)
      .then(job.resolve, job.reject)
      .finally(() => {
        clients.delete(job.id);
        running--;
        if (job.limitMs > 60000) longRunning = false;
        if (usesCV(job)) cvRunning = false;
        drain();
      });
  }
  queue.forEach((job, i) => job.waiting?.(i + 1));
}
export function enqueue(job) {
  if (clients.has(job.id) || queue.length >= 60)
    return Promise.reject(Error("채점 대기 중"));
  clients.add(job.id);
  return new Promise((resolve, reject) => {
    const entry = {
      ...job,
      resolve,
      reject,
      cancel() {
        const index = queue.indexOf(entry);
        if (index < 0) return;
        queue.splice(index, 1);
        clients.delete(job.id);
        reject(Error("채점 취소"));
        drain();
      },
    };
    queue.push(entry);
    if (job.signal.aborted) return entry.cancel();
    job.signal.addEventListener("abort", entry.cancel, { once: true });
    drain();
  });
}
