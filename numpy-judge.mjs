import { createServer } from "node:http";
import { once } from "node:events";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

// Only immutable interpreter assets are served here. The classroom server,
// instructor credentials and answer keys are never passed to this origin.
async function launch() {
  const { chromium } = await import("playwright-core");
  const dir = "node_modules/pyodide/";
  const packages = JSON.parse(readFileSync(dir + "pyodide-lock.json", "utf8"))
    .packages;
  const files = new Map([
    ["/", ["text/html", Buffer.from("<!doctype html><title>AC</title>")]],
    ["/runner.js", ["text/javascript", readFileSync("dist/runner.js")]],
  ]);
  for (const name of [
    "pyodide.js",
    "pyodide.asm.js",
    "pyodide.asm.wasm",
    "pyodide-lock.json",
    "python_stdlib.zip",
    packages.numpy.file_name,
    packages["opencv-python"].file_name,
  ]) {
    const mime = name.endsWith(".js")
      ? "text/javascript"
      : name.endsWith(".wasm")
        ? "application/wasm"
        : "application/octet-stream";
    files.set("/py/" + name, [mime, readFileSync(dir + name)]);
  }
  const assets = createServer((req, res) => {
    const file = files.get(req.url);
    if (
      !file ||
      req.method !== "GET" ||
      req.headers.host !==
        assets.address()?.address + ":" + assets.address()?.port
    ) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, {
      "Content-Type": file[0],
      "Content-Length": file[1].length,
      "Cache-Control": "private, max-age=3600",
      "Content-Security-Policy":
        "default-src 'none'; script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval'; connect-src 'self'; worker-src " +
        (req.url === "/" ? "'self'" : "'none'") +
        "; frame-ancestors 'none'",
    });
    res.end(file[1]);
  });
  assets.listen(0, "127.0.0.1");
  await once(assets, "listening");
  const origin = "http://127.0.0.1:" + assets.address().port;
  try {
    const candidates = [
      ...new Set(
        [
          process.env.ProgramFiles,
          process.env["ProgramFiles(x86)"],
          process.env.LOCALAPPDATA,
        ]
          .filter(Boolean)
          .flatMap((root) =>
            [
              "Microsoft/Edge/Application/msedge.exe",
              "Google/Chrome/Application/chrome.exe",
            ].map((p) => join(root, p)),
          ),
      ),
    ].filter((p) => existsSync(p));
    let browser, err;
    for (const executablePath of candidates.length ? candidates : [undefined]) {
      try {
        browser = await chromium.launch({
          executablePath,
          headless: true,
          chromiumSandbox: true,
          timeout: 12000,
        });
        break;
      } catch (e) {
        err = e;
      }
    }
    if (!browser) throw err;
    browser.on("disconnected", () => {
      assets.close();
      if (current === browser) {
        current = null;
        launching = null;
      }
    });
    current = browser;
    return { browser, origin };
  } catch (e) {
    assets.close();
    throw e;
  }
}
let current,
  launching,
  idle,
  active = 0;
export async function closeNumpy() {
  clearTimeout(idle);
  const instance = await launching?.catch(() => null);
  await instance?.browser.close().catch(() => {});
}
export async function numpySession(signal, cv = false, limitMs = 2000) {
  clearTimeout(idle);
  active++;
  let context,
    closed = false;
  async function dispose() {
    if (closed) return;
    closed = true;
    signal.removeEventListener("abort", dispose);
    await context?.close().catch(() => {});
    if (!--active) {
      idle = setTimeout(closeNumpy, 30000);
      idle.unref();
    }
  }
  try {
    const { browser, origin } = await (launching ??= launch().catch((e) => {
      launching = null;
      throw e;
    }));
    context = await browser.newContext({
      serviceWorkers: "block",
      acceptDownloads: false,
    });
    signal.throwIfAborted();
    signal.addEventListener("abort", dispose, { once: true });
    const page = await context.newPage();
    await page.goto(origin, { timeout: 10000 });
    // Prepare the next interpreter while the current one runs. Each worker
    // sees a single input and is terminated before its result leaves this page.
    await page.evaluate(({cv, limitMs}) => {
      const pool = [];
      function prepare() {
        const worker = new Worker("/runner.js", { name: cv ? "opencv" : "numpy" });
        const ready = new Promise((resolve) => {
          const timer = setTimeout(() => resolve(false), cv ? 90000 : 30000);
          const finish = (ok) => {
            clearTimeout(timer);
            resolve(ok);
          };
          worker.onerror = () => finish(false);
          worker.onmessage = ({ data }) => finish(data?.ready === true);
        });
        return { worker, ready };
      }
      window.runCase = async (code, input, remaining) => {
        while (pool.length < Math.min(cv ? 1 : 2, remaining)) pool.push(prepare());
        const { worker, ready } = pool.shift();
        if (!(await ready)) throw Error("Python 패키지 초기화 실패");
        return new Promise((resolve) => {
          const start = performance.now();
          const timeout = () => finish("", "시간 초과 · " + limitMs / 1000 + "초", limitMs);
          const timer = setTimeout(timeout, limitMs);
          function finish(output, error, ms) {
            clearTimeout(timer);
            worker.terminate();
            resolve({ output, error, ms });
          }
          worker.onerror = () =>
            finish("", "실행 오류", performance.now() - start);
          worker.onmessage = ({ data }) => {
            const ms = performance.now() - start;
            if (ms >= limitMs) return timeout();
            if (
              typeof data?.output !== "string" ||
              typeof data?.error !== "string"
            )
              return finish("", "실행 오류", ms);
            if (new TextEncoder().encode(data.output).length > 16384)
              return finish("", "출력 한도 초과", ms);
            finish(data.output, data.error.slice(-1400), ms);
          };
          worker.postMessage({ code, input });
        });
      };
    }, {cv, limitMs});
    return {
      dispose,
      execute: (code, input, remaining) =>
        page.evaluate(
          (args) => window.runCase(...args),
          [code, input, remaining],
        ),
    };
  } catch (e) {
    await dispose();
    throw e;
  }
}
