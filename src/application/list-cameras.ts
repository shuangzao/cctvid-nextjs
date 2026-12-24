import { recommend, searchCameras, haversineKm, type Camera } from "@/src/domain/camera";
import { cameraRepository } from "@/src/infrastructure/camera-repository";

export interface ListQuery { q?: string; filter?: string; wilayah?: string; provinsi?: string; ids?: string[];
  lat?: number; lng?: number; dekat?: string; offset?: number; limit?: number }
export function toUiCamera(c: Camera) {
  return { ...c, thumbnailUrl: `https://cctvid.invitnesia.com/media/thumbs/${c.id}.jpg`, hasAudio: c.audio, streamType: c.radio ? "radio" : "hls", isLive: true,
    viewCount: 0, likeCount: 0, dislikeCount: 0, commentCount: 0 };
}
export function listCameras(query: ListQuery, statusMap: Record<string, { online: boolean | null }> = {}) {
  const all = cameraRepository.all();
  let list = query.q ? searchCameras(query.q) : [...all];
  if (query.wilayah) list = list.filter((c) => c.wilayah === query.wilayah);
  if (query.provinsi) list = list.filter((c) => c.provinsi === query.provinsi);
  const f = query.filter || "semua";
  if (f === "bersuara" || f === "audio") list = list.filter((c) => c.audio);
  else if (["pemerintah", "tol", "media", "kampus", "sekolah", "swasta"].includes(f))
    list = list.filter((c) => c.kategori === f || (f === "kampus" && c.kategori === "sekolah"));
  if (f === "online") list = list.filter((c) => statusMap[c.url]?.online === true);
  else if (f === "offline") list = list.filter((c) => statusMap[c.url]?.online === false);
  let nearestWilayah: string | null = null, nearestKm: number | null = null;
  if (query.lat != null && query.lng != null && Number.isFinite(query.lat) && Number.isFinite(query.lng)) {
    for (const w of cameraRepository.wilayah()) {
      const ref = all.find((c) => c.wilayah === w && c.lat != null);
      if (!ref) continue;
      const km = haversineKm(query.lat, query.lng, ref.lat!, ref.lng!);
      if (nearestKm == null || km < nearestKm) { nearestKm = km; nearestWilayah = w; }
    }
  }
  const ordered = query.ids?.length
    ? query.ids.map((id) => all.find((c) => c.id === id)).filter((c): c is Camera => Boolean(c))
    : recommend(list, { lat: query.lat, lng: query.lng,
        wilayah: query.dekat || nearestWilayah || undefined, query: query.q }, list.length);
  const offset = Math.max(0, query.offset || 0);
  const limit = Math.min(500, Math.max(1, query.limit || 144));
  const counts = { semua: all.length, online: all.filter((c) => statusMap[c.url]?.online === true).length, offline: all.filter((c) => statusMap[c.url]?.online === false).length,
    bersuara: all.filter((c) => c.audio).length,
    pemerintah: all.filter((c) => c.kategori === "pemerintah").length,
    tol: all.filter((c) => c.kategori === "tol").length,
    media: all.filter((c) => c.kategori === "media").length,
    kampus: all.filter((c) => c.kategori === "kampus" || c.kategori === "sekolah").length };
  return { ok: true, cameras: ordered.slice(offset, offset + limit).map(toUiCamera),
    items: ordered.slice(offset, offset + limit).map(toUiCamera),
    total: ordered.length, counts, nearestWilayah, nearestKm,
    wilayah: cameraRepository.wilayah().map((nama) => ({ nama,
      slug: nama.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      jumlah: all.filter((c) => c.wilayah === nama).length })),
    provinsi: cameraRepository.provinsi() };
}
