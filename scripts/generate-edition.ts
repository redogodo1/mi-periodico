import fs from "node:fs";
import path from "node:path";
import { generateFullEdition } from "../src/lib/news-generator";
import type { EditionSlot } from "../src/lib/types";

function loadLocalEnvIfPresent() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf-8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

async function main() {
  loadLocalEnvIfPresent();
  const argSlot = (process.argv[2] as EditionSlot | undefined) || "manual";
  const slot: EditionSlot =
    argSlot === "morning" || argSlot === "evening" ? argSlot : "manual";

  console.log(`[MiPeriódico] Generando edición (${slot})...`);
  const result = await generateFullEdition(slot);
  console.log(
    `[MiPeriódico] Edición creada: "${result.edition.title}" | Repos: ${result.stats.repoUpdates} | Noticias web: ${result.stats.webArticles} | AnyPS5: ${
      result.stats.anyps5Percent !== null ? `${result.stats.anyps5Percent}%` : "N/A"
    }`
  );
  process.exit(0);
}

main().catch((err) => {
  console.error("[MiPeriódico] Error generando edición:", err);
  process.exit(1);
});
