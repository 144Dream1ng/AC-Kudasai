import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const dir = mkdtempSync(join(tmpdir(), "ac-test-"));
const server = spawn(process.execPath, ["server.mjs"], {
  env: {
    ...process.env,
    TEACHER_PASSWORD: "test",
    CLASS_PASSWORD: "530142",
    PORT: "0",
    DATA_DIR: dir,
  },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  const url =
    "http://127.0.0.1:" +
    String((await once(server.stdout, "data"))[0])
      .trim()
      .split(" ")
      .pop();
  browser = await chromium.launch({
    channel: existsSync("C:/Program Files/Google/Chrome/Application/chrome.exe")
      ? "chrome"
      : undefined,
  });
  async function page(path = "") {
    const p = await browser.newPage({ viewport: { width: 1366, height: 850 } });
    p.setDefaultTimeout(15000);
    p.on("pageerror", (e) => console.error(e));
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 200));
    });
    await p.goto(url + path);
    return p;
  }
  const [a, b, t] = await Promise.all([page(), page(), page("/teacher")]);
  async function joinRoom(p, name, pin = "530142") {
    if (p !== t) {
      await p.getByPlaceholder("닉네임 입력").fill(name);
      await p.getByPlaceholder("수업 비밀번호").fill(pin);
      const team = p.getByRole("combobox", { name: "팀 선택" });
      if (!(await team.inputValue()))
        assert.ok(await p.locator("form button.primary").isDisabled());
      await team.selectOption(p === a ? "A" : "B");
    } else await p.locator("input").fill(name);
    await p.locator("form button.primary").click();
  }
  await a.screenshot({ path: ".test-gate.png" });
  await joinRoom(t, "wrong");
  await t.locator(".bad").waitFor();
  await joinRoom(t, "test");
  await joinRoom(a, "미쿠", "bad");
  await a.getByText(/수업 비밀번호를 확인/).waitFor();
  await joinRoom(a, "미쿠");
  await t.getByText("미쿠").waitFor();
  await joinRoom(b, "미쿠");
  await b.locator(".bad").waitFor();
  await joinRoom(b, "루카");
  await t.getByText("루카").waitFor();
  await Promise.all(
    [a, b].map((p) => p.getByText("수업 시작 대기 중").waitFor()),
  );
  assert.equal(await a.locator(".monaco-editor").count(), 0);
  await t.getByText("수업 시작", { exact: true }).click();
  await Promise.all([a, b].map((p) => p.locator(".monaco-editor").waitFor()));
  assert.ok(await a.getByLabel("2단계", { exact: true }).isDisabled());
  await a.getByLabel("단계 접기").click();
  await a.getByLabel("단계 펼치기").click();
  console.log("lobby ok");
  await a.evaluate(() => document.fonts.ready);
  await a.screenshot({ path: ".test-ui.png" });
  async function code(src) {
    await a.locator(".view-lines").click({ position: { x: 42, y: 10 } });
    await a.keyboard.press("Control+a");
    await a.keyboard.insertText(src);
    await a
      .waitForFunction(
        (s) => localStorage.code1001.replaceAll("\r", "") === s,
        src,
        { timeout: 2500 },
      )
      .catch(async (e) => {
        console.log(
          await a.evaluate(() => JSON.stringify(localStorage.code1001)),
        );
        throw e;
      });
  }
  async function click(name) {
    await a.getByRole("button", { name, exact: true }).click();
  }
  await code("print(1)");
  await click("제출");
  await a.getByText(/첫 오답 #1/).waitFor();
  assert.match(await a.locator(".judge").innerText(), /40 \/ 100/);
  assert.doesNotMatch(await a.locator(".judge").innerText(), /20 5|333334/);
  await t.locator("td").getByText("40", { exact: true }).waitFor();
  await a.screenshot({ path: ".test-result.png" });
  await b.getByText("제출 통계", { exact: true }).click();

  await b.locator("td").getByText("미쿠", { exact: true }).waitFor();
  assert.match(await b.locator(".judge").innerText(), /8 B/);
  console.log("stats ok");
  console.log("partial ok");
  await a.reload();
  await a.getByText("print", { exact: true }).first().waitFor();
  await code("N,K=map(int,input().split())\nprint((N+K-1)//K)");
  await a.locator("textarea:not(.inputarea)").last().fill("31 5");
  await click("실행");
  await a.locator("pre").getByText("7", { exact: true }).waitFor();
  await click("제출");
  await a.getByText(/정답!/).waitFor();
  await t.locator("td").getByText("100", { exact: true }).waitFor();
  await t.screenshot({ path: ".test-dashboard.png" });
  await b.locator(".judge").getByText("100", { exact: true }).waitFor();
  await b.screenshot({ path: ".test-stats.png" });
  await b.locator("select").selectOption("bytes");
  assert.match(await b.locator(".judge tbody tr").first().innerText(), /8 B/);
  await b.getByLabel("정답만").check();
  assert.equal(await b.locator(".judge tbody tr").count(), 1);
  await click("팝업 닫기");
  await click("제출 기록");
  assert.equal(await a.locator("dialog[open] tbody tr").count(), 2);
  await click("닫기");
  await t.getByText("입장 QR").click();
  await t.locator(".qr img").waitFor();
  console.log("AC ok");
  await code("while True: pass");
  await click("실행");
  await a.getByText(/시간 초과/).waitFor();
  await code("print(42)");
  await click("실행");
  await a.locator("pre").getByText("42", { exact: true }).waitFor();
  console.log("timeout recovery ok");
  await click("2단계");
  await a.getByText("남은 응원봉은 몇 개?", { exact: true }).last().waitFor();
  await a.screenshot({ path: ".test-next.png" });
  assert.ok(await b.getByLabel("2단계", { exact: true }).isDisabled());
  await a.reload();
  await a.locator(".monaco-editor").waitFor();
  for (const [i, solution] of [
    "n,k=map(int,input().split())\\nprint((-n)%k)",
    "n=int(input())\\nprint(n*(n-1)//2)",
    "import math\\nprint(math.lcm(*map(int,input().split())))",
  ].entries()) {
    await a.locator(".view-lines").click({ position: { x: 42, y: 10 } });
    await a.keyboard.press("Control+a");
    await a.keyboard.insertText(solution.replaceAll("\\n", "\n"));
    await click("제출");
    await a.getByText("정답!", { exact: true }).waitFor();
    await click(i === 2 ? "모든 단계 완료" : "다음 단계");
  }
  t.on("dialog", (d) => d.accept());
  await t.getByText("수업 일시정지").click();
  await a.getByText("수업 시작 대기 중").waitFor();
  await t.getByText("수업 시작", { exact: true }).click();
  await a.locator(".monaco-editor").waitFor();
  console.log("4 stages and pause ok");
} finally {
  await browser?.close();
  server.kill();
}
