import { isSessionAuthenticated } from "@/lib/auth";
import { getEditionWithArticles, getLatestAnyPS5Percent, listEditions } from "@/lib/storage";
import { NewspaperApp } from "@/components/NewspaperApp";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const authenticated = await isSessionAuthenticated();
  if (!authenticated) {
    return (
      <NewspaperApp
        initial={{
          authenticated: false,
          editions: [],
          edition: null,
          articles: [],
          anyps5Percent: null,
          portwatchPercent: null,
          portwatchLeader: null,
        }}
      />
    );
  }

  const [editions, current, anyps5] = await Promise.all([
    listEditions(14),
    getEditionWithArticles(),
    getLatestAnyPS5Percent(),
  ]);

  return (
    <NewspaperApp
      initial={{
        authenticated: true,
        editions,
        edition: current.edition,
        articles: current.articles,
        anyps5Percent: anyps5.percent,
        portwatchPercent: null,
        portwatchLeader: null,
      }}
    />
  );
}
