import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
const base = "node_modules/pyodide/";
const { version } = JSON.parse(readFileSync(base + "package.json", "utf8"));
for (const name of ["numpy", "opencv-python"]) {
  const { file_name, sha256 } = JSON.parse(
    readFileSync(base + "pyodide-lock.json", "utf8"),
  ).packages[name];
  const cache = "runtime/" + file_name;
  const valid = (data) =>
    createHash("sha256").update(data).digest("hex") === sha256;
  mkdirSync("runtime", { recursive: true });
  let data = existsSync(cache) ? readFileSync(cache) : null;
  if (!data || !valid(data)) {
    const res = await fetch(
      "https://cdn.jsdelivr.net/pyodide/v" + version + "/full/" + file_name,
    );
    if (!res.ok) throw Error("Pyodide download failed: " + res.status);
    data = Buffer.from(await res.arrayBuffer());
    if (!valid(data)) throw Error("Pyodide SHA-256 mismatch");
    writeFileSync(cache, data);
  }
  writeFileSync(base + file_name, data);
  console.log("Pyodide verified:", file_name);
}
