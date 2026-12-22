import { isSessionAuthenticated } from "@/lib/auth";
import { getEditionWithArticles, listEditions } from "@/lib/storage";
import { emptyCounters } from "@/lib/counters";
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
          counters: [],
        }}
      />
    );
  }

  const [editions, current, counters] = await Promise.all([
    listEditions(14),
    getEditionWithArticles(),
    emptyCounters(),
  ]);

  return (
    <NewspaperApp
      initial={{
        authenticated: true,
        editions,
        edition: current.edition,
        articles: current.articles,
        counters,
      }}
    />
  );
}
