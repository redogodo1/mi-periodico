import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isSessionAuthenticated } from "@/lib/auth";
import { isBuiltInCounter, listCounters, readCounters } from "@/lib/counters";
import { isSafeExternalUrl } from "@/lib/safe-fetch";
import { getCounterSettings, saveCustomCounters, saveHiddenCounters } from "@/lib/storage";
import { locateNumber, readPageNumbers } from "@/lib/web-number";

const MAX_CUSTOM_COUNTERS = 6;

const unauthorized = () => NextResponse.json({ error: "No autorizado" }, { status: 401 });
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

const PostSchema = z.object({
  label: z.string().trim().min(1).max(24),
  url: z.string().trim().max(2000),
  before: z.string().max(100),
  after: z.string().max(100),
  index: z.number().int().min(0),
});

const IdSchema = z.object({ id: z.string().min(1).max(80) });

/** Current values. Private: the list is the reader's, so only their browser may cache it. */
export async function GET() {
  if (!(await isSessionAuthenticated())) return unauthorized();
  const counters = await readCounters();
  const maxAge = counters.some((c) => c.value === null) ? 30 : 300;
  return NextResponse.json({ counters }, { headers: { "Cache-Control": `private, max-age=${maxAge}` } });
}

export async function POST(req: NextRequest) {
  if (!(await isSessionAuthenticated())) return unauthorized();
  const parsed = PostSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("Escribe un nombre de hasta 24 letras y elige un número.", 400);
  const url = isSafeExternalUrl(parsed.data.url);
  if (!url) return fail("Ese enlace no es válido.", 400);

  const page = await readPageNumbers(url.toString());
  if (!page) return fail("No se puede leer esa página ahora.", 502);
  if (!locateNumber(page.numbers, parsed.data)) return fail("Ese número ya no está en la página. Búscalo otra vez.", 409);

  const { custom } = await getCounterSettings();
  if (custom.length >= MAX_CUSTOM_COUNTERS) return fail(`Puedes tener hasta ${MAX_CUSTOM_COUNTERS} contadores.`, 409);
  await saveCustomCounters([...custom, { ...parsed.data, id: crypto.randomUUID(), url: url.toString() }]);
  return NextResponse.json(await listCounters());
}

/** Adds back a built-in counter the reader removed. */
export async function PATCH(req: NextRequest) {
  if (!(await isSessionAuthenticated())) return unauthorized();
  const parsed = IdSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("Datos inválidos", 400);
  const { hidden } = await getCounterSettings();
  await saveHiddenCounters(hidden.filter((id) => id !== parsed.data.id));
  return NextResponse.json(await listCounters());
}

export async function DELETE(req: NextRequest) {
  if (!(await isSessionAuthenticated())) return unauthorized();
  const parsed = IdSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("Datos inválidos", 400);
  const { id } = parsed.data;
  const { custom, hidden } = await getCounterSettings();
  if (isBuiltInCounter(id)) await saveHiddenCounters([...new Set([...hidden, id])]);
  else await saveCustomCounters(custom.filter((c) => c.id !== id));
  return NextResponse.json(await listCounters());
}
