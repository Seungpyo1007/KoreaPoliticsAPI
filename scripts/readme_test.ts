import { assertEquals } from "@std/assert";

// README.md is the original and README.en.md follows it. The counts in both, and the ones the docs
// intro repeats, have to stay the same when a release changes them.
const numbers = (text: string) =>
  text.match(/\d[\d,]*\d|\d/g)!.map((n) => n.replace(/,$/, "")).filter((n) =>
    +n.replaceAll(",", "") > 12
  )
    .sort();

const ko = await Deno.readTextFile("README.md");
const en = await Deno.readTextFile("README.en.md");

Deno.test("README.en.md has the same numbers as README.md", () => {
  assertEquals(numbers(en), numbers(ko));
});

Deno.test("both READMEs link to each other at the top", () => {
  assertEquals(
    ko.includes('<p align="center">한국어 | <a href="README.en.md">English</a></p>'),
    true,
  );
  assertEquals(en.includes('<p align="center"><a href="README.md">한국어</a> | English</p>'), true);
});

Deno.test("counts in the docs intro match README.md", () => {
  const intro = Deno.readTextFileSync("docs/intro.md");
  const missing = [...new Set(intro.match(/\d{1,3}(?:,\d{3})+/g) ?? [])].filter((n) =>
    !ko.includes(n)
  );
  assertEquals(missing, []);
});
