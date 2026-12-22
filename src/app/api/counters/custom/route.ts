import { NextRequest, NextResponse } from "next/server";
import { isSessionAuthenticated } from "@/lib/auth";
import { FIRST_JOURNAL_ID } from "@/lib/journal";
import { listCounters } from "@/lib/counters";
import { isSafeExternalUrl } from "@/lib/safe-fetch";
import { rankNumbers, readPageNumbers } from "@/lib/web-number";

const unauthorized = () => NextResponse.json({ error: "No autorizado" }, { status: 401 });
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** The reader's counters, without reading their pages. */
export async function GET() {
  if (!(await isSessionAuthenticated())) return unauthorized();
  return NextResponse.json(await listCounters(FIRST_JOURNAL_ID));
}

/** Lists the numbers of a page so the reader can pick one. Saves nothing. */
export async function POST(req: NextRequest) {
  if (!(await isSessionAuthenticated())) return unauthorized();
  const body = (await req.json().catch(() => null)) as { url?: unknown } | null;
  const raw = typeof body?.url === "string" ? body.url.trim() : "";
  const url = isSafeExternalUrl(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  if (!raw || !url) return fail("Pega el enlace de una página, como https://ejemplo.com.", 400);

  const page = await readPageNumbers(url.toString());
  if (!page) return fail("No se puede leer esa página. Puede que bloquee el acceso automático.", 502);
  if (!page.numbers.length) {
    return fail("No se ve ningún número en esa página. Puede que los cargue después de abrirse; prueba con otro enlace.", 422);
  }
  return NextResponse.json({
    url: url.toString(),
    title: page.title || url.hostname,
    numbers: rankNumbers(page.numbers),
  });
}
