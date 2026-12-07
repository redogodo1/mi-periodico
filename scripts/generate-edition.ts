import fs from "node:fs";
import path from "node:path";
import { generateFullEdition } from "../src/lib/news-generator";
import { scheduledPublishAt } from "../src/lib/publish-time";
import { EditionSlotTakenError, listEditions } from "../src/lib/storage";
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

  let publishNotBefore: Date | undefined;

  // Deduplicate scheduled runs (morning/evening) if an edition for today's slot already exists
  if (slot === "morning" || slot === "evening") {
    const todaySpain = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Madrid",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    const recent = await listEditions(8);
    const alreadyExists = recent.some(
      (e) => e.editionDate === todaySpain && e.slot === slot
    );
    if (alreadyExists) {
      console.log(
        `[MiPeriódico] Ya existe una edición "${slot}" para hoy (${todaySpain}). Omitiendo duplicado.`
      );
      process.exit(0);
    }
    publishNotBefore = scheduledPublishAt(slot, todaySpain);
  }

  const isQuick = process.argv.includes("--quick");
  console.log(`[MiPeriódico] Generando edición (${slot}${isQuick ? ", quick" : ""})...`);
  const isGithubActions = process.env.GITHUB_ACTIONS === "true";
  let result;
  try {
    result = await generateFullEdition(slot, {
      isQuickManual: isQuick,
      source: isGithubActions ? "github_actions" : "cli",
      publishNotBefore,
    });
  } catch (err) {
    if (err instanceof EditionSlotTakenError) {
      console.log(
        `[MiPeriódico] La edición "${err.slot}" de ${err.editionDate} ya fue publicada por otro proceso.`
      );
      process.exit(0);
    }
    throw err;
  }
  console.log(
    `[MiPeriódico] Edición creada: "${result.edition.title}" | Total: ${result.articles.length} | Repos: ${result.stats.repoUpdates} | Noticias web: ${result.stats.webArticles} | AnyPS5: ${
      result.stats.anyps5Percent !== null ? `${result.stats.anyps5Percent}%` : "N/A"
    }`
  );
  process.exit(0);
}

main().catch((err) => {
  console.error("[MiPeriódico] Error generando edición:", err);
  process.exit(1);
});
