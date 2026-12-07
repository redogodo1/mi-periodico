import fs from "node:fs";
import path from "node:path";
import { countArticleFeedback, pruneOldEditions } from "../src/lib/storage";

const MIN_DAYS = 7;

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
  const apply = process.argv.includes("--apply");
  const daysArg = process.argv.find((a) => a.startsWith("--days="));
  const keepDays = daysArg ? Number(daysArg.slice("--days=".length)) : 14;
  if (!Number.isInteger(keepDays) || keepDays < MIN_DAYS) {
    throw new Error(`--days debe ser un entero de ${MIN_DAYS} o más`);
  }

  const feedbackBefore = await countArticleFeedback();
  const result = await pruneOldEditions({ keepDays, dryRun: !apply });
  const feedbackAfter = await countArticleFeedback();

  console.log(`[MiPeriódico] Fecha de corte: ${result.cutoffDate} (se conservan ${keepDays} días)`);
  console.log(
    `[MiPeriódico] ${apply ? "Borradas" : "A borrar (ensayo, usa --apply)"}: ${result.editions.length} ediciones, ${result.articlesDeleted} artículos, ${result.editionLogsDeleted} registros de edición, ${result.seenVideosDeleted} vídeos procesados`
  );
  for (const e of result.editions) console.log(`  ${e.editionDate}/${e.slot}`);

  if (feedbackAfter < feedbackBefore) {
    throw new Error(`article_feedback bajó de ${feedbackBefore} a ${feedbackAfter}`);
  }
}

main().catch((err) => {
  console.error("[MiPeriódico] Error al limpiar ediciones:", err);
  process.exit(1);
});