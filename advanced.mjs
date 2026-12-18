import { readFileSync } from "node:fs";

// Only the public statement and examples go to students. The server keeps
// the remaining four test cases, as it does for stages 1–7.
function problem(folder, title, limitMs, question) {
  const read = file => readFileSync(new URL("./problems/" + folder + "/" + file, import.meta.url),
    "utf8").replaceAll("\r\n", "\n");
  const tests = JSON.parse(read("ac-tests.json"));
  const document = read("problem.md");
  const sections = document.split(/^#{2,3} 예제 입력 \d+\s*$/m);
  const intro = sections.shift();
  const markdown = intro.slice(intro.indexOf("## ")).replace(/^# /gm, "## ").replace(/^## 별표.*$/m, "").trim();
  const explanations = [];
  const examples = sections.map(section => {
    const [before, input, between, output, rest] = section.split(/^`{3}(?:text)?[ \t]*$/m);
    if (before.trim() || !between.includes("예제 출력") || rest === undefined)
      throw Error(folder + " example format");
    explanations.push(rest.replace(/^### 예제 \d+ 설명/m, "").trim());
    return [input.trim(), output.trim()];
  });
  if (tests.length !== 5 || tests[0].some((s,i) => s.trim() !== examples[0][i]))
    throw Error(folder + " public case mismatch");
  return { title, limitMs, markdown, tests, extraSamples: examples.slice(1), explanations, question };
}

export const advanced = [
  problem("elaina", "교육 목적으로 구매했습니다.", 2000,
    "6차원 배열을 만들지 않고 각 층의 구간 합을 구하려면 어떤 연산을 분리해야 할까?"),
  problem("09-nozomi", "어느 쪽이 노조미게?", 15000,
    "분류 점수가 가장 높은 사진을 버려야 오차가 줄어드는 경우가 있을까?"),
  problem("anya", "아냐, 땅콩이 몇 개인지 알아!", 2000,
    "침식과 팽창의 순서를 바꾸면 가느다란 틈과 부스러기는 어떻게 될까?"),
  problem("ed", "평범하게만 하면 돼요!　〜まんぼう、されど算定上はマンボ〜", 3600000,
    "같은 장부의 중복과 최초 귀환 이전의 중복을 어떻게 구별했을까?"),
];
