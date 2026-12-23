import { recommend } from "@/src/domain/camera";
import { cameraRepository } from "@/src/infrastructure/camera-repository";
import { toUiCamera } from "./list-cameras";
export function getCameraWithRelated(id: string) {
  const camera = cameraRepository.byId(id);
  if (!camera) return null;
  const related = recommend(cameraRepository.all().filter((c) => c.id !== id),
    { wilayah: camera.wilayah, query: camera.nama }, 30);
  return { camera: toUiCamera(camera), related: related.map(toUiCamera),
    totalCameras: cameraRepository.all().length };
}
