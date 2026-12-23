import Wilayah from "@/ui/pages/Wilayah";
import { cameraRepository } from "@/src/infrastructure/camera-repository";
export const revalidate = 3600;
export default function Page() {
  const all = cameraRepository.all();
  const wilayah = cameraRepository.wilayah().map((nama) => {
    const rows = all.filter((c) => c.wilayah === nama);
    return { nama, slug: nama.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      jumlah: rows.length, provinsi: rows[0]?.provinsi ?? null,
      audio: rows.filter((c) => c.audio).length };
  }).sort((a, b) => b.jumlah - a.jumlah);
  return <Wilayah wilayah={wilayah} totalCameras={all.length} />;
}
