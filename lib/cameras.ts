import raw from "@/data/cameras.json";

export type Camera = {
  id: string; wilayah: string; nama: string; url: string; sumber: string;
  kategori: string; sesi: boolean; cors: string | null; provinsi: string | null;
  lat: number | null; lng: number | null; audio: boolean; radio: boolean;
};
export const cameras = raw as Camera[];
export const byId = new Map(cameras.map((c) => [c.id, c]));
export const wilayahList = [...new Set(cameras.map((c) => c.wilayah))].sort((a, b) => a.localeCompare(b, "id"));
export const provinsiList = [...new Set(cameras.map((c) => c.provinsi).filter(Boolean) as string[])].sort();
export const kategoriLabel: Record<string, string> = {
  pemerintah: "Pemerintah", tol: "Tol", media: "Media · TV · Radio",
  kampus: "Kampus & Sekolah", sekolah: "Kampus & Sekolah", swasta: "Swasta",
};
export function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number) {
  const r = 6371, dLat = ((bLat - aLat) * Math.PI) / 180, dLng = ((bLng - aLng) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos((aLat * Math.PI) / 180) * Math.cos((bLat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(a));
}
function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967295; }

/** Rekomendasi multi-sinyal: jarak, wilayah/provinsi sama, audio, CORS langsung,
 *  friksi sesi, kata kunci tempat publik, jam sibuk WIB, afinitas riwayat lokal,
 *  eksplorasi deterministik harian, lalu diversifikasi MMR wilayah/kategori. */
export function scoreCamera(c: Camera, opts: { lat?: number; lng?: number; wilayah?: string; query?: string; affinityWilayah?: Record<string, number>; affinityKategori?: Record<string, number> } = {}) {
  let s = 0;
  const nama = c.nama.toLowerCase();
  if (opts.lat != null && opts.lng != null && c.lat != null && c.lng != null) {
    const km = haversineKm(opts.lat, opts.lng, c.lat, c.lng);
    s += 42 * Math.exp(-km / 45) + (km < 15 ? 18 : km < 50 ? 8 : 0);
  }
  if (opts.wilayah) {
    if (c.wilayah === opts.wilayah) s += 46;
    const ref = cameras.find((x) => x.wilayah === opts.wilayah);
    if (ref?.provinsi && c.provinsi === ref.provinsi) s += 10;
  }
  if (c.audio) s += 9;
  if (c.cors === "*") s += 7;
  if (c.sesi) s -= 8;
  if (/alun|pasar|simpang|taman|masjid|stasiun|terminal|pelabuhan|bandara/.test(nama)) s += 6;
  const hourWib = (new Date().getUTCHours() + 7) % 24;
  if (hourWib >= 6 && hourWib <= 9 || hourWib >= 16 && hourWib <= 19) { if (c.kategori === "tol") s += 7; }
  if (opts.query) {
    const q = opts.query.toLowerCase();
    if (nama.includes(q)) s += 40; else if (c.wilayah.toLowerCase().includes(q)) s += 24;
    for (const t of q.split(/\s+/)) if (t.length > 2 && nama.includes(t)) s += 6;
  }
  s += Math.min(18, (opts.affinityWilayah?.[c.wilayah] || 0) * 4);
  s += Math.min(10, (opts.affinityKategori?.[c.kategori] || 0) * 2);
  const day = new Date().toISOString().slice(0, 10);
  s += hash(c.id + day) * 5; // eksplorasi harian, stabil dalam sehari
  return s;
}
export function recommend(list: Camera[], opts: Parameters<typeof scoreCamera>[1] = {}, limit = 400) {
  const scored = list.map((c) => ({ c, s: scoreCamera(c, opts) })).sort((a, b) => b.s - a.s).slice(0, limit);
  const picked: Camera[] = [], usedW = new Map<string, number>(), usedK = new Map<string, number>();
  const pool = [...scored];
  while (pool.length && picked.length < limit) {
    let best = 0, bestVal = -Infinity;
    for (let i = 0; i < Math.min(pool.length, 80); i++) {
      const { c, s } = pool[i];
      const v = s - (usedW.get(c.wilayah) || 0) * 3.2 - (usedK.get(c.kategori) || 0) * 0.7;
      if (v > bestVal) { bestVal = v; best = i; }
    }
    const [{ c }] = pool.splice(best, 1);
    picked.push(c);
    usedW.set(c.wilayah, (usedW.get(c.wilayah) || 0) + 1);
    usedK.set(c.kategori, (usedK.get(c.kategori) || 0) + 1);
  }
  return picked;
}
export function searchCameras(q: string) {
  const tokens = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!tokens.length) return cameras;
  return cameras.filter((c) => {
    const hay = `${c.nama} ${c.wilayah} ${c.provinsi || ""} ${c.kategori} ${c.sumber}`.toLowerCase();
    return tokens.every((t) => hay.includes(t));
  });
}
