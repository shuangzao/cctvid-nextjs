import { NextRequest, NextResponse } from "next/server";
import { cameras, recommend, searchCameras, wilayahList, provinsiList, haversineKm } from "@/lib/cameras";

export const runtime = "edge";
export const revalidate = 300;

export function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const q = (p.get("q") || "").trim();
  const filter = p.get("filter") || "semua";
  const wilayah = p.get("wilayah") || "";
  const provinsi = p.get("provinsi") || "";
  const lat = p.get("lat") ? Number(p.get("lat")) : undefined;
  const lng = p.get("lng") ? Number(p.get("lng")) : undefined;
  const page = Math.max(1, Number(p.get("page") || 1));
  const per = Math.min(96, Math.max(12, Number(p.get("per") || 48)));

  let list = q ? searchCameras(q) : [...cameras];
  if (wilayah) list = list.filter((c) => c.wilayah === wilayah);
  if (provinsi) list = list.filter((c) => c.provinsi === provinsi);
  if (filter === "audio") list = list.filter((c) => c.audio);
  else if (["pemerintah", "tol", "media", "kampus", "sekolah", "swasta"].includes(filter))
    list = list.filter((c) => c.kategori === filter || (filter === "kampus" && c.kategori === "sekolah"));

  const counts = {
    semua: cameras.length,
    audio: cameras.filter((c) => c.audio).length,
    pemerintah: cameras.filter((c) => c.kategori === "pemerintah").length,
    tol: cameras.filter((c) => c.kategori === "tol").length,
    media: cameras.filter((c) => c.kategori === "media").length,
    kampus: cameras.filter((c) => c.kategori === "kampus" || c.kategori === "sekolah").length,
  };
  let nearestWilayah: string | null = null, nearestKm: number | null = null;
  if (lat != null && lng != null && Number.isFinite(lat) && Number.isFinite(lng)) {
    for (const w of wilayahList) {
      const ref = cameras.find((c) => c.wilayah === w && c.lat != null);
      if (!ref) continue;
      const km = haversineKm(lat, lng, ref.lat!, ref.lng!);
      if (nearestKm == null || km < nearestKm) { nearestKm = km; nearestWilayah = w; }
    }
  }
  const ordered = recommend(list, { lat, lng, wilayah: wilayah || nearestWilayah || undefined, query: q }, list.length);
  const total = ordered.length;
  const items = ordered.slice((page - 1) * per, page * per);
  return NextResponse.json(
    { items, total, page, per, pages: Math.ceil(total / per), counts, wilayah: wilayahList, provinsi: provinsiList, nearestWilayah, nearestKm },
    { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=86400" } },
  );
}
