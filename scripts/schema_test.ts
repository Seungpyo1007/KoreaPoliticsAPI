import { assertEquals } from "@std/assert";
import { Ajv2020 } from "ajv/dist/2020.js";

const ajv = new Ajv2020({ allErrors: true, strict: true });
for (const entry of Deno.readDirSync("schema")) {
  ajv.addSchema(JSON.parse(Deno.readTextFileSync(`schema/${entry.name}`)));
}
const photo = ajv.getSchema("https://github.com/Seungpyo1007/KoreaPoliticsAPI/schema/photo.json")!;

const record = (license: string) => ({
  person_id: "go-geon-1938",
  source_url: "https://upload.wikimedia.org/wikipedia/commons/a/aa/x.jpg",
  license,
  attribution: "누군가",
  source_urls: ["https://commons.wikimedia.org/wiki/File:x.jpg"],
  checked_at: "2026-11-29",
});

// KOGL types 2-4 stay out: type 2 forbids commercial use, which CC BY 4.0 data allows, and
// types 3-4 forbid changes, while the app and the homepage show every photo in greyscale.
Deno.test("photo licences: public domain is accepted, KOGL types 2 to 4 are not", () => {
  for (const ok of ["kogl-1", "cc-by", "cc-by-sa", "permitted", "unconfirmed", "public-domain"]) {
    assertEquals(photo(record(ok)), true, ok);
  }
  for (const no of ["kogl-2", "kogl-3", "kogl-4"]) assertEquals(photo(record(no)), false, no);
});
