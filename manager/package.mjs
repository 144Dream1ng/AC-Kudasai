import {
  cpSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
} from "node:fs";
import { join, dirname, resolve, relative } from "node:path";
import { execFileSync } from "node:child_process";
const root = process.argv[2] || "release/AC-Server-v2.7.0",
  app = root + "/app";
mkdirSync(app + "/runtime", { recursive: true });
const base = process.env.WINDIR + "/Microsoft.NET/Framework64/v4.0.30319";
execFileSync(
  base + "/csc.exe",
  [
    "/nologo",
    "/target:winexe",
    "/platform:x64",
    "/codepage:65001",
    "/out:" + resolve(root, "AC Server.exe"),
    ...["WindowsBase", "PresentationFramework", "PresentationCore"].map(
      (x) => "/reference:" + resolve(base, "WPF", x + ".dll"),
    ),
    "/reference:System.Xaml.dll",
    resolve("manager/Manager.cs"),
  ],
  { stdio: "inherit" },
);
for (const file of [
  "server.mjs",
  "room.mjs",
  "stages.mjs",
  "vision.mjs",
  "advanced.mjs",
  "judge.mjs",
  "numpy-judge.mjs",
  "judge-worker.mjs",
  "runtime/python315.zip",
  "runtime/python.wasm",
  "runtime/LICENSE",
])
  copyFileSync(file, app + "/" + file);
copyFileSync("manager/window.xaml", app + "/window.xaml");
copyFileSync(process.execPath, app + "/node.exe");
copyFileSync("manager/guide.txt", root + "/START.txt");
copyFileSync("manager/Start Server.bat", root + "/Start Server.bat");
cpSync("dist", app + "/dist", { recursive: true });
for (const name of ["frieren", "miku", "yuuka"]) {
  const dir = "problems/" + name;
  mkdirSync(join(app, dir), { recursive: true });
  for (const file of ["ac-tests.json", "samples.json"])
    copyFileSync(join(dir, file), join(app, dir, file));
}
for (const name of ["elaina", "09-nozomi", "anya", "ed"]) {
  const dir = "problems/" + name;
  mkdirSync(join(app, dir), { recursive: true });
  for (const file of ["ac-tests.json", "problem.md"])
    copyFileSync(join(dir, file), join(app, dir, file));
}
const seen = new Set();
function dep(name, parent) {
  let dir = resolve(parent, "node_modules", name);
  while (!existsSync(join(dir, "package.json"))) {
    if (parent === process.cwd()) throw Error(name);
    parent = dirname(parent);
    dir = resolve(parent, "node_modules", name);
  }
  if (seen.has(dir)) return;
  seen.add(dir);
  const target = join(app, relative(process.cwd(), dir));
  cpSync(dir, target, {
    recursive: true,
    filter: (p) =>
      !relative(dir, p).startsWith("node_modules") && !p.endsWith(".map"),
  });
  for (const dependency in JSON.parse(readFileSync(join(dir, "package.json")))
    .dependencies)
    dep(dependency, dir);
}
for (const name of [
  "qrcode",
  "socket.io",
  "@bjorn3/browser_wasi_shim",
  "pyodide",
  "playwright-core",
])
  dep(name, process.cwd());
if (existsSync("runtime/NODE-LICENSE"))
  copyFileSync("runtime/NODE-LICENSE", app + "/NODE-LICENSE.txt");
for (const name of [
  "monaco-editor",
  "react",
  "react-dom",
  "react-markdown", "remark-math", "remark-gfm", "rehype-katex", "katex",
  "lucide-react",
  "@fontsource-variable/noto-sans-kr",
  "socket.io-client",
  "engine.io-client",
]) {
  const dir = "node_modules/" + name;
  for (const file of readdirSync(dir).filter((f) => /^license/i.test(f)))
    copyFileSync(
      join(dir, file),
      app + "/" + name.replace("/", "-") + "-" + file + ".txt",
    );
}
console.log("Packaged", seen.size, "runtime dependencies");
