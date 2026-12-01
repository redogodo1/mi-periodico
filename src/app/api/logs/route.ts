import { NextResponse } from "next/server";
import { isSessionAuthenticated } from "@/lib/auth";
import { listEditionLogs } from "@/lib/storage";

export async function GET() {
  if (!(await isSessionAuthenticated())) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const logs = await listEditionLogs(30);
  return NextResponse.json({ logs });
}
