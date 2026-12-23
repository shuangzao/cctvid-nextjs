import Search from "@/ui/pages/Search";
import { listCameras } from "@/src/application/list-cameras";
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ search_query?: string }> }) {
  const { search_query = "" } = await searchParams;
  const data = listCameras({ q: search_query, limit: 200 });
  return <Search query={search_query} cameras={data.cameras as never} totalCameras={data.counts.semua} />;
}
