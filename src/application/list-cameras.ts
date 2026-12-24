import { recommend, searchCameras, haversineKm, type Camera } from "@/src/domain/camera";
import { cameraRepository } from "@/src/infrastructure/camera-repository";

export type SortKey = "rekomendasi" | "nama" | "wilayah";

export interface ListQuery {
  q?: string;
  /** Param lama satu dimensi: bersuara|audio|pemerintah|tol|media|kampus|online|offline. */
  filter?: string;
  /** Kategori, boleh gabungan koma: "tol,media". kampus mencakup sekolah. */
  kategori?: string;
  audio?: boolean;
  status?: string;
  wilayah?: string;
  provinsi?: string;
  sort?: string;
  ids?: string[];
  lat?: number; lng?: number; dekat?: string; offset?: number; limit?: number;
}

const KATEGORI = ["pemerintah", "tol", "media", "kampus", "sekolah", "swasta"];
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function matchKategori(c: Camera, wanted: Set<string>) {
  if (wanted.has(c.kategori)) return true;
  // "Kampus & Sekolah" satu label untuk dua nilai kategori di data.
  return wanted.has("kampus") && c.kategori === "sekolah";
}

export function toUiCamera(c: Camera) {
  // streamType data (mp3/mp4) jangan ditimpa radio/hls: 7 radio mp3 tanpa
  // ekstensi URL dan 20 mp4 Garut bergantung padanya agar Player tidak
  // memperlakukannya sebagai HLS. Radio HLS tetap "radio" (overlay Player),
  // Player membedakan audio vs HLS dari ekstensi .m3u8.
  const rawType = (c as Camera & { streamType?: string }).streamType;
  const streamType = rawType === "mp3" || rawType === "mp4" ? rawType : c.radio ? "radio" : "hls";
  return { ...c, thumbnailUrl: `https://media.invitnesia.com/thumbs/${c.id}.jpg`, hasAudio: c.audio, streamType, isLive: true,
    viewCount: 0, likeCount: 0, dislikeCount: 0, commentCount: 0 };
}

export function listCameras(query: ListQuery, statusMap: Record<string, { online: boolean | null }> = {}) {
  const all = cameraRepository.all();
  let list = query.q ? searchCameras(query.q) : [...all];

  // --- Terjemahkan param lama filter= ke dimensi baru, lalu gabung (AND)
  // dengan param eksplisit. Nav bawah/header masih memakai filter=bersuara
  // dan filter=media, Explore memakai wilayah= — keduanya tetap jalan.
  const legacy = (query.filter || "").toLowerCase();
  const kategori = new Set(
    (query.kategori || "").split(",").map((s) => s.trim().toLowerCase()).filter((s) => KATEGORI.includes(s)),
  );
  if (KATEGORI.includes(legacy)) kategori.add(legacy);
  const audioOnly = query.audio === true || legacy === "bersuara" || legacy === "audio";
  const status = (query.status || (legacy === "online" || legacy === "offline" ? legacy : "")).toLowerCase();
  const sort: SortKey = query.sort === "nama" || query.sort === "wilayah" ? query.sort : "rekomendasi";

  // Wilayah/provinsi: cocok persis, atau lewat slug agar tautan lama/ketik
  // manual seperti wilayah=kota-bandung tetap menemukan datanya.
  const wilayahName = query.wilayah
    ? cameraRepository.wilayah().find((w) => w === query.wilayah || slugify(w) === slugify(query.wilayah!))
    : undefined;
  const provinsiName = query.provinsi
    ? cameraRepository.provinsi().find((p) => p === query.provinsi || slugify(p) === slugify(query.provinsi!))
    : undefined;
  if (query.wilayah) list = wilayahName ? list.filter((c) => c.wilayah === wilayahName) : [];
  if (query.provinsi) list = provinsiName ? list.filter((c) => c.provinsi === provinsiName) : [];
  if (kategori.size) list = list.filter((c) => matchKategori(c, kategori));
  if (audioOnly) list = list.filter((c) => c.audio);
  if (status === "online") list = list.filter((c) => statusMap[c.url]?.online === true);
  else if (status === "offline") list = list.filter((c) => statusMap[c.url]?.online === false);

  let nearestWilayah: string | null = null, nearestKm: number | null = null;
  if (query.lat != null && query.lng != null && Number.isFinite(query.lat) && Number.isFinite(query.lng)) {
    for (const w of cameraRepository.wilayah()) {
      const ref = all.find((c) => c.wilayah === w && c.lat != null);
      if (!ref) continue;
      const km = haversineKm(query.lat, query.lng, ref.lat!, ref.lng!);
      if (nearestKm == null || km < nearestKm) { nearestKm = km; nearestWilayah = w; }
    }
  }

  const byNama = (a: Camera, b: Camera) =>
    a.nama.localeCompare(b.nama, "id") || a.wilayah.localeCompare(b.wilayah, "id");
  const ordered = query.ids?.length
    ? query.ids.map((id) => all.find((c) => c.id === id)).filter((c): c is Camera => Boolean(c))
    : sort === "nama"
      ? [...list].sort(byNama)
      : sort === "wilayah"
        ? [...list].sort((a, b) => a.wilayah.localeCompare(b.wilayah, "id") || byNama(a, b))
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

  // Provinsi wilayah hanya diisi bila seluruh kameranya satu provinsi;
  // wilayah lintas provinsi (ruas tol panjang) jadi null, bukan provinsi
  // kamera pertama yang menyesatkan.
  const wilayah = cameraRepository.wilayah().map((nama) => {
    const rows = all.filter((c) => c.wilayah === nama);
    const provs = new Set(rows.map((c) => c.provinsi).filter(Boolean));
    return { nama, slug: slugify(nama), jumlah: rows.length,
      provinsi: provs.size === 1 ? [...provs][0] : null,
      audio: rows.filter((c) => c.audio).length };
  });
  const provinsiList = cameraRepository.provinsi().map((nama) => ({
    nama, slug: slugify(nama),
    jumlah: all.filter((c) => c.provinsi === nama).length,
    wilayah: wilayah.filter((w) => w.provinsi === nama).length,
  }));

  return { ok: true, cameras: ordered.slice(offset, offset + limit).map(toUiCamera),
    items: ordered.slice(offset, offset + limit).map(toUiCamera),
    total: ordered.length, counts, nearestWilayah, nearestKm,
    applied: { kategori: [...kategori], audio: audioOnly,
      status: status === "online" || status === "offline" ? status : "semua",
      provinsi: provinsiName ?? null, wilayah: wilayahName ?? null, sort },
    wilayah, provinsi: cameraRepository.provinsi(), provinsiList };
}
