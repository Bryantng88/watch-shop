import BenWatchLookup from "@/domains/watch/ui/lookup/BenWatchLookup";
import { getBenWatchLookup } from "@/domains/watch/server/list/ben-watch-lookup.service";
import { benWatchSearch } from "@/domains/watch/shared/ben-watch-lookup";
export default async function BenWatchesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <BenWatchLookup data={await getBenWatchLookup(benWatchSearch(await searchParams))} />;
}
