import Anda from "@/ui/pages/Anda";
import { cameraRepository } from "@/src/infrastructure/camera-repository";
export const revalidate = 3600;
export default function Page() {
  return <Anda totalCameras={cameraRepository.all().length} />;
}
