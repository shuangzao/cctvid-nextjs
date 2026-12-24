import Home from "@/ui/pages/Home";
import { listCameras } from "@/src/application/list-cameras";
import { fetchStatusMap } from "@/src/infrastructure/status-repository";
import { parseFilters } from "@/ui/lib/filter";

// Beranda dirender server sesuai filter di URL (dari Explore/nav bawah),
// jadi klik wilayah langsung menampilkan kamera wilayah itu tanpa kedip
// daftar umum. Data kamera in-memory, status dari snapshot statis.
export default async function Page({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const initialFilters = parseFilters((name) => {
    const value = params[name];
    return Array.isArray(value) ? value[0] : value;
  });
  const data = listCameras({
    limit: 144,
    kategori: initialFilters.kategori || undefined,
    audio: initialFilters.audio || undefined,
    status: initialFilters.status,
    provinsi: initialFilters.provinsi || undefined,
    wilayah: initialFilters.wilayah || undefined,
    sort: initialFilters.sort,
  }, await fetchStatusMap());
  return <Home cameras={data.cameras as never} totalCamerasHome={data.counts.semua}
    initialTotal={data.total} initialFilters={initialFilters}
    filterCounts={data.counts} wilayah={data.wilayah} provinsiList={data.provinsiList} />;
}
