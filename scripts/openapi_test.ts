import { assert, assertEquals } from "@std/assert";
import { Ajv2020 } from "ajv/dist/2020.js";
import type { Json, Kind } from "./checks.ts";
import { NAMES, readData, records } from "./bundle.ts";
import { readSources } from "./docs.ts";
import { openapi, rewriteRef } from "./openapi.ts";

const src = await readSources();
const groups = await readData();
const doc = openapi(src, groups);

Deno.test("refs between schema files point inside components", () => {
  assertEquals(rewriteRef("common.json#/$defs/date", "term"), "#/components/schemas/common.date");
  assertEquals(rewriteRef("#/$defs/url", "common"), "#/components/schemas/common.url");
  assertEquals(
    rewriteRef("person.json#/properties/id", "term"),
    "#/components/schemas/person/properties/id",
  );
  assertEquals(
    rewriteRef("#/$defs/entry", "research_group"),
    "#/components/schemas/research_group/$defs/entry",
  );
});

Deno.test("every $ref in openapi.json resolves", () => {
  const broken: string[] = [];
  const resolve = (ref: string) => {
    let n: Json = doc;
    for (const p of ref.slice(2).split("/")) n = n?.[p.replaceAll("~1", "/").replaceAll("~0", "~")];
    return n;
  };
  const walk = (n: Json) => {
    if (Array.isArray(n)) n.forEach(walk);
    else if (n && typeof n === "object") {
      if (typeof n.$ref === "string" && resolve(n.$ref) === undefined) broken.push(n.$ref);
      Object.values(n).forEach(walk);
    }
  };
  walk(doc);
  assertEquals(broken, []);
});

Deno.test("every shipped record and example validates against its OpenAPI schema", () => {
  // strict off: the root holds OpenAPI keys (paths, info) that are not JSON Schema keywords
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  ajv.addSchema({ ...doc, $id: "openapi" });
  const failed: string[] = [];
  for (const [kind, name] of Object.entries(NAMES) as [Kind, string][]) {
    const list = doc.paths[`/v1/${name}`].get.responses["200"].content["application/json"].schema;
    const validate = ajv.compile({ $ref: `openapi${list.properties.results.items.$ref}` });
    for (const r of records(kind, groups.get(kind) ?? [])) {
      if (!validate(r)) failed.push(`${name}: ${ajv.errorsText(validate.errors)}`);
    }
    const one = doc.paths[`/v1/${name}/{id}`]?.get.responses["200"].content["application/json"];
    if (one) {
      assert(one.example, `${name} has no example`);
      if (!validate(one.example)) {
        failed.push(`${name} example: ${ajv.errorsText(validate.errors)}`);
      }
    }
  }
  assertEquals(failed.slice(0, 5), []);
});

Deno.test("every API type has a list path", () => {
  for (const name of Object.values(NAMES)) assert(doc.paths[`/v1/${name}`], name);
  assertEquals(doc.paths["/v1/ruling_periods/{id}"], undefined);
});
