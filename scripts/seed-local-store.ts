import fs from "node:fs";
import path from "node:path";
import { mapArticleRow, mapEditionRow } from "../src/lib/storage";

// Fills data/local-store.json with production editions so the UI can be checked locally.
// Input: the "dump" value of this read-only query, saved as JSON:
//
//   select json_build_object(
//     'editions', (select json_agg(e) from (select * from editions order by created_at desc limit 3) e),
//     'articles', (select json_agg(a) from articles a
//                  where edition_id in (select id from editions order by created_at desc limit 3))
//   ) as dump;
//
// Replaces editions and articles; keeps the rest of the local store.

const STORE_PATH = path.join(process.cwd(), "data", "local-store.json");

type Row = Record<string, unknown>;

function main() {
  const input = process.argv[2];
  if (!input) throw new Error("Uso: npm run seed:local -- <volcado.json>");
  const dump = JSON.parse(fs.readFileSync(input, "utf-8")) as { editions?: Row[]; articles?: Row[] };
  const editions = (dump.editions ?? []).map(mapEditionRow);
  const articles = (dump.articles ?? []).map(mapArticleRow);
  if (!editions.length) throw new Error("El volcado no trae ediciones");

  const store = fs.existsSync(STORE_PATH) ? JSON.parse(fs.readFileSync(STORE_PATH, "utf-8")) : {};
  fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
  fs.writeFileSync(STORE_PATH, JSON.stringify({ ...store, editions, articles }, null, 2), "utf-8");
  console.log(`local-store.json: ${editions.length} ediciones, ${articles.length} artículos`);
}

main();
