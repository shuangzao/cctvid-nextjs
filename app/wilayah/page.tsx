import Wilayah from "@/ui/pages/Wilayah";
import { listCameras } from "@/src/application/list-cameras";
export const revalidate = 3600;
export default function Page() {
  // Pakai agregasi yang sama dengan /api/cameras: provinsi wilayah hanya
  // bila satu provinsi, lintas provinsi jadi null (chip "Lainnya").
  const data = listCameras({ limit: 1 });
  const wilayah = [...data.wilayah]
    .sort((a, b) => b.jumlah - a.jumlah || a.nama.localeCompare(b.nama, "id"));
  return <Wilayah wilayah={wilayah} totalCameras={data.counts.semua} />;
}
