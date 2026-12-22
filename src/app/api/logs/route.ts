import { NextResponse } from "next/server";
import { getSessionJournalId } from "@/lib/auth";
import { listEditionLogs } from "@/lib/storage";

export async function GET() {
  const journalId = await getSessionJournalId();
  if (!journalId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const logs = await listEditionLogs(journalId, 30);
  return NextResponse.json({ logs });
}
