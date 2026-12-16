// 받는 법: the code sample switches language.
import { $, countUp, dot, esc, fileOf, fmt, getJSON, isPhone, light, once, play, reduce, slidePill } from "./util.js";
import { HOST } from "./api.js";
/* ------------------------------------------------------------------ 받는 법 */

export function ways() {
  const langs = [
    `BASE=${HOST}/v1\n\ncurl -s $BASE/people/go-geon-1938\n\n# 목록은 끝에 / 를 붙임\ncurl -s $BASE/terms/ | jq '.count'`,
    `const base = '${HOST}/v1';\nconst res = await fetch(\`\${base}/people/go-geon-1938\`);\nconst person = await res.json();\n\nconsole.log(person.name, person.source_urls);`,
    `import requests\n\nbase = "${HOST}/v1"\nperson = requests.get(f"{base}/people/go-geon-1938").json()\n\nprint(person["name"], person["source_urls"])`,
  ];
  const code = $("#code-api");
  const tabs = document.querySelector(".langs");
  const pick = (n) => {
    code.textContent = langs[n];
    play(code, "go", 400);
    tabs.querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", Number(b.dataset.lang) === n));
  };
  tabs.onclick = (e) => { const b = e.target.closest("button[data-lang]"); if (b) pick(Number(b.dataset.lang)); };
  pick(0);
}
