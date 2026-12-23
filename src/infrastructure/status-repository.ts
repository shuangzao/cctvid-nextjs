/** Status kamera dari checker existing (VPS), di-cache di Edge Vercel.
 *  Gagal ambil = peta kosong, kartu tampil "Belum dicek" (jujur). */
export type StatusMap = Record<string, { online: boolean | null; checked_at: number | null; latency_ms: number | null }>;
let cache: { at: number; map: StatusMap } | null = null;
export async function fetchStatusMap(): Promise<StatusMap> {
  if (cache && Date.now() - cache.at < 5 * 60 * 1000) return cache.map;
  try {
    const res = await fetch("http://109.123.235.168:30116/status.json", { next: { revalidate: 300 } });
    if (!res.ok) return cache?.map ?? {};
    const data = await res.json();
    const map = (data.cameras ?? {}) as StatusMap;
    cache = { at: Date.now(), map };
    return map;
  } catch { return cache?.map ?? {}; }
}
