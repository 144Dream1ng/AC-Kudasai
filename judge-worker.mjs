import { readFileSync } from "node:fs";
import {
  WASI,
  File,
  OpenFile,
  PreopenDirectory,
  ConsoleStdout,
} from "@bjorn3/browser_wasi_shim";

// Each test gets a new Wasm instance. The only preopened directory is virtual.
const python = await WebAssembly.compile(readFileSync("runtime/python.wasm"));
const library = new File(readFileSync("runtime/python315.zip"), {
  readonly: true,
});
export function execute(code, input) {
  let output = "",
    error = "",
    total = 0;
  const sink = (fn) =>
    new ConsoleStdout((data) => {
      total += data.length;
      if (total > 16384) throw Error("출력 한도 초과");
      fn(Buffer.from(data).toString("utf8"));
    });
  const wasi = new WASI(
    ["python", "-I", "-S", "-B", "-c", code],
    [],
    [
      new OpenFile(new File(Buffer.from(input + "\n"), { readonly: true })),
      sink((s) => (output += s)),
      sink((s) => (error += s)),
      new PreopenDirectory(
        "/usr/local/lib",
        new Map([["python315.zip", library]]),
      ),
    ],
    { debug: false },
  );
  const imports = wasi.wasiImport;
  for (const item of WebAssembly.Module.imports(python)) {
    if (
      !imports[item.name] ||
      /^(sock_|path_(?!open|filestat_get)|fd_(allocate|filestat_set|pwrite))/.test(
        item.name,
      )
    )
      imports[item.name] = () => 76;
  }
  const instance = new WebAssembly.Instance(python, {
    wasi_snapshot_preview1: imports,
  });
  const start = performance.now();
  const status = wasi.start(instance);
  const ms = performance.now() - start;
  return {
    output: output.trimEnd(),
    error: status ? error.trim().slice(-1400) || "실행 오류" : "",
    ms,
  };
}
if (process.send) {
  process.on("disconnect", () => process.exit(0));
  execute("print(0)", "");
  process.on("message", ({ code, input }) => {
    try {
      process.send(execute(code, input));
    } catch (e) {
      process.send({
        error: e.message === "출력 한도 초과" ? e.message : "실행 오류",
        output: "",
        ms: 0,
      });
    }
  });
  process.send({ ready: true });
}
