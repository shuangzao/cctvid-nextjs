import { cameras, byId, wilayahList, provinsiList, type Camera } from "@/src/domain/camera";
/** Repository data kamera (seluruh data existing, dibundel; siap diganti
 *  Vercel Blob/KV/Postgres gratis tanpa mengubah domain/application). */
export const cameraRepository = {
  all: (): Camera[] => cameras,
  byId: (id: string) => byId.get(id),
  wilayah: () => wilayahList,
  provinsi: () => provinsiList,
};
