import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";
import { readFileSync, existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stages } from "./stages.mjs";
assert.deepEqual(
  stages[3].tests,
  JSON.parse(readFileSync("problems/hitori/ac-tests.json", "utf8")),
);
assert.deepEqual(
  stages[1].tests,
  JSON.parse(readFileSync("problems/rezero/ac-tests.json", "utf8")),
);
assert.deepEqual(
  stages[2].tests,
  JSON.parse(readFileSync("problems/denji/ac-tests.json", "utf8")),
);
const dir = mkdtempSync(join(tmpdir(), "ac-test-"));
const server = spawn(process.execPath, ["server.mjs"], {
  cwd: process.env.AC_TEST_APP || process.cwd(),
  env: {
    ...process.env,
    HOST: "127.0.0.1",
    TEACHER_PASSWORD: "test",
    CLASS_PASSWORD: "0142",
    PORT: "0",
    DATA_DIR: dir,
  },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
browserTest: try {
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
    await p.context().route("**/*", (route) =>
      route
        .request()
        .url()
        .startsWith(url + "/")
        ? route.continue()
        : route.abort(),
    );
    await p.goto(url + path);
    return p;
  }
  const [a, b, t] = await Promise.all([page(), page(), page("/teacher")]);
  async function hit(p, name) {
    await p.getByRole("button", { name, exact: true }).click();
  }
  assert.equal(
    await a.locator("html").evaluate((el) => getComputedStyle(el).colorScheme),
    "dark",
  );
  await hit(t, "화이트 모드");
  await t.locator("input").fill("test");
  await hit(t, "현황판 열기");
  await hit(t, "팀 관리");
  await t.getByLabel("새 팀 이름").fill("레전드 PS팀\n팬클럽 A팀");
  await hit(t, "팀 저장");
  await t.getByText("팀을 저장했어요.").waitFor();
  await t.screenshot({ path: ".test-roster.png" });
  await hit(t, "현황판으로");
  async function login(p, teamIndex, name, pin = "0142") {
    await p.getByLabel("팀 선택").selectOption({ index: teamIndex });
    await p.getByLabel("닉네임", { exact: true }).fill(name);
    await p.getByLabel("수업 비밀번호").fill(pin);
    await hit(p, "입장하기");
  }
  const first = "코딩냥";
  await login(a, 1, first, "0000");
  await a.getByText("수업 비밀번호를 확인해 주세요.").waitFor();
  await login(a, 1, first);
  await a.locator(".monaco-editor").waitFor();
  await login(b, 1, "  코딩냥  ");
  await b.getByText(/같은 팀에서 이미/).waitFor();
  await login(b, 2, "별빛");
  await b.locator(".monaco-editor").waitFor();
  console.log("teams, nickname registration & duplicate protection ok");
  async function code(src) {
    await a.locator(".view-lines").click({ position: { x: 42, y: 10 } });
    await a.keyboard.press("Control+a");
    await a.keyboard.insertText(src);
    await a.getByText(/저장됨 ·/).waitFor();
  }
  async function click(name) {
    await hit(a, name);
  }
  async function expectEmpty() {
    const lines = a.locator(".view-lines");
    await lines.locator(".view-line").first().waitFor();
    assert.equal((await lines.innerText()).trim(), "");
  }
  await expectEmpty();
  assert.equal(await a.locator("aside .banner h1").innerText(), "진심 펀치");
  assert.equal(
    await a.locator(".console textarea").inputValue(),
    "999999 999 10 0",
  );
  if (process.argv.includes("--selection")) {
    await t.getByRole("button",{name:/문제 관리/}).click();
    const picker = t.locator(".problem-picker");
    const check = n => picker.getByRole("checkbox").nth(n-1);
    const apply = () => hit(t, "선택 적용");
    await hit(t,"전체 해제");
    await check(1).check();
    await check(3).check();
    await check(10).check();
    await t.screenshot({path:".test-selection.png"});
    await apply();
    await t.getByText("문제 관리 · 3/11").waitFor();
    await a.waitForFunction(()=>document.querySelectorAll("nav .step").length===3);
    assert.equal(await a.locator("nav .step").count(),3);
    await code("print(1)");
    await click("제출");
    await a.getByText("정답!",{exact:true}).waitFor();
    await click("다음 단계");
    await a.locator("aside .banner h1").getByText(stages[2].title).waitFor();
    await code("print(345)");
    await hit(t,"전체 해제");
    await apply();
    await a.getByText("강사가 문제를 선택하고 있어요").waitFor();
    await b.getByText("강사가 문제를 선택하고 있어요").waitFor();
    await check(10).check();
    await apply();
    await a.locator("aside .banner h1").getByText(stages[9].title).waitFor();
    assert.equal(await a.locator("nav .step").count(),1);
    await check(3).check();
    await apply();
    await a.getByText("345",{exact:true}).first().waitFor();
    assert.equal(await a.getByLabel("10단계",{exact:true}).isDisabled(),true);
    t.on("dialog",d=>d.accept());
    await hit(t,"수업 종료");
    await a.getByText(/0 \/ 200점/).waitFor();
    const csv=t.waitForEvent("download");
    await hit(t,"결과 CSV 저장");
    const data=readFileSync(await (await csv).path(),"utf8");
    assert.ok(data.includes('"3단계","10단계"') && !data.includes('"1단계"'));
    await hit(t,"종료 취소");
    await a.locator(".monaco-editor").waitFor();
    await t.getByRole("button",{name:/문제 관리/}).click();
    await hit(t,"전체 선택");
    await apply();
    await a.locator("aside .banner h1").getByText(stages[1].title).waitFor();
    assert.equal(await a.locator("nav .step").count(),11);
    await a.getByText(/학습 진행률.*1 \/ 11/).waitFor();
    console.log("teacher selection, next enabled, no stages, score recovery, CSV and student draft OK");
    break browserTest;
  }
  await a.screenshot({ path: ".test-punch.png" });
  await code("import numpy as np\nprint(np.dot([1, 2], [3, 4]))");
  await click("화이트 모드");
  await a.locator(".monaco-editor.vs").first().waitFor();
  await a.reload();
  await a.locator(".monaco-editor.vs").first().waitFor();
  await a
    .locator(".numpy-info")
    .getByText(/NumPy 제출 가능/)
    .waitFor();
  assert.ok(
    !(await a.locator("header").innerText()).includes("학생 강사 2026"),
  );
  await click("실행");
  await a
    .locator(".console pre")
    .getByText("11", { exact: true })
    .waitFor({ timeout: 45000 });
  await a.screenshot({ path: ".test-light.png" });
  await click("테스트 케이스");
  await a.getByLabel("1번 기대 출력 (정답)").fill("11");
  await click("전체 실행");
  await a.getByText("1 / 1 통과", { exact: true }).waitFor();
  await a.getByLabel("1번 입력").fill("12 5");
  await a.getByLabel("1번 기대 출력 (정답)").fill("3");
  await click("테스트 닫기");
  await click("다크 모드");
  await a.locator(".monaco-editor.vs-dark").first().waitFor();
  console.log("dark default, light persisted, numpy run & practice ok");
  await code("print(123)");
  a.once("dialog", (d) => d.accept());
  await a.getByTitle("초기화", { exact: true }).click();
  await a.getByText(/저장됨 ·/).waitFor();
  await expectEmpty();
  await code("print(int(input().split()[0]))");
  await click("제출");
  await a.getByText(/첫 오답 #1/).waitFor();
  assert.match(await a.locator(".judge").innerText(), /40 \/ 100/);
  await a.reload();
  await a.getByText("print", { exact: true }).first().waitFor();
  await hit(b, "화이트 모드");
  await hit(b, "통계");
  await b.getByText("표시할 통계가 없습니다.").waitFor();
  await code(
    "from numpy import ceil\nN,K=map(int,input().split())\nprint(int(ceil(N/K)))",
  );
  await click("테스트 케이스");
  const practice = a.getByRole("dialog", { name: "내 테스트 케이스" });
  await click("케이스 추가");
  await practice.getByLabel("2번 입력").fill("31 5");
  await practice.getByLabel("2번 기대 출력 (정답)").fill("6");
  await click("케이스 추가");
  await practice.getByLabel("3번 입력").fill("10 0");
  await practice.getByLabel("3번 기대 출력 (정답)").fill("0");
  await click("전체 실행");
  await practice.getByText("1 / 3 통과").waitFor();
  assert.equal(await practice.locator("pre").nth(1).innerText(), "7");
  assert.match(
    await practice.locator("pre").last().innerText(),
    /ZeroDivisionError/,
  );
  await a.screenshot({ path: ".test-practice.png" });
  await click("3번 삭제");
  await practice.getByLabel("2번 기대 출력 (정답)").fill("7");
  await click("테스트 닫기");
  await a.reload();
  await click("테스트 케이스");
  assert.equal(await practice.getByLabel("2번 입력").inputValue(), "31 5");
  await click("전체 실행");
  await practice.getByText("2 / 2 통과").waitFor();
  await click("테스트 닫기");
  console.log(
    "practice add, expected, mismatch, error, delete, reload, rerun ok",
  );
  await a.locator(".console textarea").fill("31 5");
  await click("실행");
  await a.locator(".console pre").getByText("7", { exact: true }).waitFor();
  await code("import numpy as np\nprint(np.int64(1))");
  await a
    .locator(".console button")
    .filter({ hasText: "예제 불러오기" })
    .click();
  await click("실행");
  await a.locator(".console pre").getByText("1", { exact: true }).waitFor();
  await click("제출");
  await a.locator(".checking").waitFor();
  assert.equal(await a.locator(".judge .verdict").count(), 0);
  await a.screenshot({ path: ".test-judging.png" });
  await a.getByText(/정답!/).waitFor({ timeout: 60000 });
  assert.equal(await a.locator(".judge tbody tr .ok").count(), 5);
  console.log("NumPy server grade 5/5");
  await t.locator("td").getByText("100", { exact: true }).waitFor();
  await t.screenshot({ path: ".test-dashboard.png" });
  await b.locator(".rankings tbody tr").first().waitFor();
  assert.equal(await b.locator(".rankings tbody tr").count(), 1);
  await b.screenshot({ path: ".test-stats.png" });
  await b.getByRole("button", { name: /코드 길이.*정렬/ }).click();
  await b.getByRole("tab", { name: "제출 현황" }).click();
  assert.equal(await b.locator(".rankings tbody tr").count(), 2);
  await hit(b, "← 문제로 돌아가기");
  await click("팝업 닫기");
  await click("제출 기록");
  await a.getByText("코드 보기", { exact: true }).last().click();
  assert.equal(
    await a.locator(".source-code").innerText(),
    "print(int(input().split()[0]))",
  );
  await click("닫기");
  await code("print(999)");
  await t.locator("tbody tr").first().locator(".chart").click();
  await t.locator(".review pre").getByText("print(999)").waitFor();
  await t.locator(".review").getByText(/40점/).click();
  await t
    .locator(".review pre")
    .getByText("print(int(input().split()[0]))")
    .waitFor();
  const c = await page();
  await c.getByLabel("팀 선택").selectOption({ index: 1 });
  await c.getByLabel("닉네임", { exact: true }).fill("새싹");
  await c.screenshot({ path: ".test-gate.png" });
  await click("로그아웃");
  await a.getByText("이전 접속이 종료되었습니다.").waitFor();
  async function resume(p) {
    await login(p, 1, first);
    await hit(p, "재입장 요청");
    await p.getByText(/이 탭에서 기다려/).waitFor();
    t.once("dialog", (d) => d.accept());
    await hit(t, "재입장 승인");
    await p.getByText("999", { exact: true }).first().waitFor();
  }
  await resume(c);
  await c.close();
  await t.locator("tbody tr").first().getByText("오프라인").waitFor();
  await resume(a);
  console.log("stats, history, teacher approved return and draft ok");
  await code("while True: pass");
  await click("테스트 케이스");
  await click("전체 실행");
  await practice.getByRole("button", { name: "중지" }).click();
  await practice.getByText("실행을 중지했어요.").waitFor();
  await click("테스트 닫기");
  await click("실행");
  await a.getByText(/시간 초과/).waitFor();
  await code("print(42)");
  await click("실행");
  await a.locator(".console pre").getByText("42", { exact: true }).waitFor();
  console.log("timeout recovery ok");
  await click("2단계");
  await a.getByText("또 처음부터라고?", { exact: true }).last().waitFor();
  await a.screenshot({ path: ".test-next.png" });
  assert.ok(await b.getByLabel("2단계", { exact: true }).isDisabled());
  await a.reload();
  await a.locator(".monaco-editor").waitFor();
  for (const [i, solution] of [
    readFileSync("problems/rezero/solution.py", "utf8"),
    readFileSync("problems/denji/solution.py", "utf8"),
    readFileSync("problems/hitori/solution.py", "utf8"),
    ...["frieren", "miku", "yuuka", "elaina", "09-nozomi", "anya", "ed"].map(name =>
      readFileSync("problems/" + name + "/solution.py", "utf8")),
  ].entries()) {
    await expectEmpty();
    await a.locator(".view-lines").click({ position: { x: 42, y: 10 } });
    await a.keyboard.press("Control+a");
    await a.evaluate((src) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData("text/plain", src);
      document.activeElement.dispatchEvent(
        new ClipboardEvent("paste", {
          bubbles: true,
          cancelable: true,
          clipboardData,
        }),
      );
    }, solution);
    if (i !== 2) {
      const stage = stages[i + 1];
      const name = ["rezero", "denji", "hitori", "frieren", "miku", "yuuka", "elaina", "09-nozomi", "anya", "ed"][i];
      assert.equal(await a.locator("aside .banner h1").innerText(), stage.title);
      if (i >= 6) {
        assert.equal(await a.locator(".katex-error, .full-problem del").count(), 0);
        await a.locator("nav .step[aria-current]").waitFor();
        await a.screenshot({path: ".test-" + name + ".png"});
      }
      if (i === 1) await a.screenshot({ path: ".test-denji.png" });
      const samples = [stage.tests[0], ...stage.extraSamples];
      for (const [index, [input, expected]] of samples.entries()) {
        await click(`예제 ${index + 1} 불러오기`);
        assert.equal(await a.locator(".console textarea").inputValue(), input);
        await click("실행");
        await a
          .locator(".console pre")
          .getByText(expected, { exact: true })
          .waitFor({timeout: 45000});
        if (!index) await a.screenshot({ path: `.test-${name}-example.png` });
      }
      console.log(name + " samples " + samples.length + "/" + samples.length);
    }
    if (i === 2) {
      await a
        .locator("aside h1")
        .filter({ hasText: "고토 히토리의 최악의 망상" })
        .waitFor();
      assert.ok(!(await a.locator("aside").innerText()).includes("N과 K"));
      await a.screenshot({ path: ".test-hitori.png" });
      for (const n of [1, 2, 3]) {
        const sample = (ext) =>
          readFileSync(`problems/hitori/tests/sample${n}.${ext}`, "utf8")
            .trim()
            .replaceAll("\r\n", "\n");
        await click(`예제 ${n} 불러오기`);
        assert.equal(
          await a.locator(".console textarea").inputValue(),
          sample("in"),
        );
        await click("실행");
        await a.waitForFunction(
          () =>
            !document
              .querySelector(".console pre")
              .innerText.includes("실행 중"),
        );
        assert.equal(
          await a.locator(".console pre").innerText(),
          sample("out"),
        );
        if (n === 1) await a.screenshot({ path: ".test-hitori-example.png" });
      }
      console.log("Hitori samples 3/3");
    }
    await click("제출");
    await a.getByText("정답!", { exact: true }).waitFor({timeout: i === 9 ? 420000 : 180000});
    await click(i === stages.length - 2 ? "모든 단계 완료" : "다음 단계");
  }
  t.on("dialog", (d) => d.accept());
  await hit(t, "수업 일시정지");
  await a.getByText("수업 일시정지").waitFor();
  await hit(t, "수업 재개");
  await a.locator(".monaco-editor").waitFor();
  console.log("all stages ok");
  await hit(t, "수업 종료");
  await a.getByText(/1100 \/ 1100점/).waitFor();
  await a.getByText("올클리어상").waitFor();
  await a
    .locator(".place1")
    .evaluate((el) =>
      Promise.all(el.getAnimations().map((anim) => anim.finished)),
    );
  await a.screenshot({ path: ".test-encore.png", fullPage: true });
  await b.setViewportSize({ width: 390, height: 844 });
  await b.getByText("오늘의 라이브 결과").waitFor();
  assert.ok(
    await b.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  const csv = t.waitForEvent("download");
  await hit(t, "결과 CSV 저장");
  assert.equal((await csv).suggestedFilename(), "AC-수업결과.csv");
  await hit(t, "종료 취소");
  await a.locator(".monaco-editor").waitFor();
  await t.setViewportSize({ width: 1024, height: 768 });
  await t.screenshot({ path: ".test-analysis.png", fullPage: true });
  console.log("final, mobile, export, undo ok");
  await a.context().setOffline(true);
  await a.locator(".offline").waitFor({ timeout: 55000 });
  await a.locator(".view-lines").click({ position: { x: 42, y: 10 } });
  await a.keyboard.press("Control+a");
  await a.keyboard.insertText("print(67890)");
  await a.context().setOffline(false);
  await a.getByText(/저장됨 ·/).waitFor();
  await a.reload();
  await a.getByText("67890", { exact: true }).first().waitFor();
  console.log("offline edit reconnected and persisted");
} catch (e) {
  for (const p of browser.contexts().flatMap((c) => c.pages()))
    console.error((await p.locator("body").innerText()).slice(0, 300));
  throw e;
} finally {
  await browser?.close();
  server.kill();
}
