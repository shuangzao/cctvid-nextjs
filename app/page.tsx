import Home from "@/ui/pages/Home";
import { listCameras } from "@/src/application/list-cameras";
import { fetchStatusMap } from "@/src/infrastructure/status-repository";
export const revalidate = 300;
export default async function Page() {
  const data = listCameras({ limit: 144 }, await fetchStatusMap());
  return <Home cameras={data.cameras as never} totalCamerasHome={data.total}
    filterCounts={data.counts} wilayah={data.wilayah} />;
}
