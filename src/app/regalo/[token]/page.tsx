import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { openGift } from "@/lib/experiments/gift";
import { SAMPLE_TOKEN } from "@/lib/experiments/gift-rules";
import { GIFT_SAMPLE } from "@/lib/experiments/gift-sample";
import { GiftPaper } from "./GiftPaper";

export const dynamic = "force-dynamic";

const title = "Te han regalado un periódico";
const description = "Un número único, impreso para una sola persona.";

// The same for every link: a chat that previews it must not learn whom it is for, nor whether it still works
export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, type: "article", locale: "es_ES" },
  robots: { index: false, follow: false, noarchive: true },
  referrer: "no-referrer",
};

/** Public on purpose: the receiver has no account and the token is the key. It shows only what the giver wrote and the news. */
export default async function GiftPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  await connection();
  if (token === SAMPLE_TOKEN) {
    const now = Date.now();
    return <GiftPaper issue={GIFT_SAMPLE} createdAt={now} expiresAt={now + 24 * 3_600_000} sample />;
  }
  const gift = await openGift(token);
  if (!gift) notFound();
  return <GiftPaper {...gift} />;
}
