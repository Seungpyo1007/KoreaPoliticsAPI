// Builds /openapi.json (OpenAPI 3.1) from schema/ so tools such as Swagger Editor, Postman or client
// generators can read the API. OpenAPI 3.1 takes JSON Schema 2020-12 as is; only the $refs between
// files are rewritten to point inside components/schemas.
import type { Json, Kind } from "./checks.ts";
import { type Entry, LICENSE, records, SCHEMA_VERSION } from "./bundle.ts";
import type { Sources } from "./docs.ts";

const SERVER = "https://koreapoliticsapi.vercel.app";

// "common.json#/$defs/date" -> "common.date"; "person.json#/properties/id" -> "person/properties/id";
// "#/$defs/entry" inside term.json -> "term/$defs/entry".
export function rewriteRef(ref: string, file: string): string {
  const [target, pointer = ""] = ref.split("#");
  const f = target ? target.replace(/\.json$/, "") : file;
  const def = pointer.match(/^\/\$defs\/([^/]+)$/);
  if (f === "common" && def) return `#/components/schemas/common.${def[1]}`;
  return `#/components/schemas/${f}${pointer}`;
}

function rewrite(node: Json, file: string): Json {
  if (Array.isArray(node)) return node.map((n) => rewrite(n, file));
  if (!node || typeof node !== "object") return node;
  const out: Json = {};
  for (const [k, v] of Object.entries(node)) {
    if (k === "$schema" || k === "$id") continue;
    out[k] = k === "$ref" ? rewriteRef(v as string, file) : rewrite(v, file);
  }
  return out;
}

export function components(schemas: Record<string, Json>): Record<string, Json> {
  const out: Record<string, Json> = {};
  for (const [file, s] of Object.entries(schemas)) {
    if (file === "common") {
      for (const [name, d] of Object.entries(s.$defs as Record<string, Json>)) {
        out[`common.${name}`] = rewrite(d, "common");
      }
    } else out[file] = rewrite(s, file);
  }
  return out;
}

const SLASH_IDS = new Set(["offices", "terms", "pledges"]);

export function openapi(src: Sources, groups: Map<Kind, Entry[]>): Json {
  const schemas = components(src.schemas);
  // ruling_periods.json describes the data file; the API ships the bare list of its periods.
  const item = (kind: Kind) =>
    kind === "ruling_periods"
      ? { $ref: "#/components/schemas/ruling_period" }
      : { $ref: `#/components/schemas/${kind}` };
  const paths: Json = {
    "/v1/index.json": {
      get: {
        operationId: "index",
        summary: "타입별 개수와 목록 주소",
        tags: ["index"],
        responses: {
          "200": {
            description: "schema_version, 라이선스, 타입별 개수와 목록 주소",
            content: { "application/json": { schema: { $ref: "#/components/schemas/Index" } } },
          },
        },
      },
    },
  };
  for (const [name, t] of Object.entries(src.reference.types as Record<string, Json>)) {
    const kind = t.kind as Kind;
    const entries = groups.get(kind) ?? [];
    const sample = t.example
      ? entries.find((e) => e.parts.join("/") === t.example)?.data
      : undefined;
    const all = records(kind, entries);
    paths[`/v1/${name}`] = {
      get: {
        operationId: `list_${name}`,
        summary: `${t.title} 전체 목록`,
        description: `${t.summary} 레코드 ${
          all.length.toLocaleString("en-US")
        }건이 한 번에 옵니다.`,
        tags: [name],
        responses: {
          "200": {
            description: `${t.title} 목록`,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["count", "results"],
                  properties: {
                    count: { type: "integer" },
                    results: { type: "array", items: item(kind) },
                  },
                },
              },
            },
          },
        },
      },
    };
    if (!t.example) continue;
    paths[`/v1/${name}/{id}`] = {
      get: {
        operationId: `get_${name}`,
        summary: `${t.title} 하나`,
        description: SLASH_IDS.has(name)
          ? `id에 \`/\`가 들어갑니다. 예: \`/v1/${name}/${t.example}\`. \`/\`를 그대로 보내도, \`%2F\`로 바꿔 보내도 됩니다.`
          : `예: \`/v1/${name}/${t.example}\``,
        tags: [name],
        parameters: [{
          name: "id",
          in: "path",
          required: true,
          schema: { type: "string" },
          example: t.example,
          description: `data/${name}/ 아래 파일 경로에서 .json을 뗀 것`,
        }],
        responses: {
          "200": {
            description: `${t.title} 레코드`,
            content: {
              "application/json": { schema: item(kind), ...(sample ? { example: sample } : {}) },
            },
          },
          "404": { description: "그런 id가 없거나 철회된 레코드" },
        },
      },
    };
  }
  // the data file wrapper never ships; keep its period item as its own component
  schemas.ruling_period = schemas.ruling_periods.properties.periods.items;
  delete schemas.ruling_periods;
  schemas.Index = {
    type: "object",
    required: ["version", "schema_version", "license", "collections"],
    properties: {
      version: { const: "v1" },
      schema_version: { type: "integer" },
      license: { type: "string" },
      collections: {
        type: "object",
        additionalProperties: {
          type: "object",
          required: ["count", "url"],
          properties: { count: { type: "integer" }, url: { type: "string" } },
        },
      },
    },
  };
  return {
    openapi: "3.1.0",
    info: {
      title: "KoreaPoliticsAPI",
      version: String(SCHEMA_VERSION),
      summary: "한국 정치인과 그들이 거친 자리를 출처와 함께 적어 둔 공개 데이터",
      description:
        "미리 만들어 둔 JSON 파일을 내려주는 정적 API입니다. 키, 가입, 요청 제한이 없습니다. " +
        "info.version은 schema_version과 같고, 필드 이름을 바꾸거나 없앨 때만 올라갑니다. " +
        `문서: ${SERVER}/docs/intro`,
      license: { name: "CC BY 4.0 (데이터)", identifier: LICENSE },
    },
    servers: [{ url: SERVER }],
    // no key, no sign-up
    security: [],
    externalDocs: { description: "KoreaPoliticsAPI 문서", url: `${SERVER}/docs/intro` },
    tags: [
      { name: "index", description: "API 목차" },
      ...Object.entries(src.reference.types as Record<string, Json>).map(([name, t]) => ({
        name,
        description: t.summary,
        externalDocs: { url: `${SERVER}/docs/reference/${name}` },
      })),
    ],
    paths,
    components: { schemas },
  };
}
