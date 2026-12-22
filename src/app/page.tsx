import { getSessionJournalId } from "@/lib/auth";
import { getEditionWithArticles, listEditions } from "@/lib/storage";
import { emptyCounters } from "@/lib/counters";
import { readExperiments } from "@/lib/experiments";
import { NewspaperApp } from "@/components/NewspaperApp";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const journalId = await getSessionJournalId();
  if (!journalId) {
    return (
      <NewspaperApp
        initial={{
          journalId: null,
          editions: [],
          edition: null,
          articles: [],
          counters: [],
          experiments: { enabled: [], data: {} },
        }}
      />
    );
  }

  const [editions, current, counters] = await Promise.all([
    listEditions(journalId, 14),
    getEditionWithArticles(journalId),
    emptyCounters(journalId),
  ]);

  return (
    <NewspaperApp
      initial={{
        journalId,
        editions,
        edition: current.edition,
        articles: current.articles,
        counters,
        experiments: await readExperiments(journalId, current.edition, current.articles),
      }}
    />
  );
}
