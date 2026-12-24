import { NextRequest, NextResponse } from "next/server";
import { listCameras } from "@/src/application/list-cameras";
import { fetchStatusMap } from "@/src/infrastructure/status-repository";
export const runtime = "edge";
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const num = (k: string) => (p.get(k) ? Number(p.get(k)) : undefined);
  const audio = p.get("audio");
  const data = listCameras({
    q: p.get("q") || undefined, ids: p.get("ids")?.split(",").filter(Boolean).slice(0, 200),
    // filter= lama (bersuara/media/...) tetap diterima; dimensi baru di bawah
    // bisa digabung dengannya.
    filter: p.get("filter") || undefined,
    kategori: p.get("kategori") || undefined,
    audio: audio === "1" || audio === "true" ? true : undefined,
    status: p.get("status") || undefined,
    sort: p.get("sort") || undefined,
    wilayah: p.get("wilayah") || undefined, provinsi: p.get("provinsi") || undefined,
    dekat: p.get("dekat") || undefined, lat: num("lat"), lng: num("lng"),
    offset: num("offset") ?? ((num("page") || 1) - 1) * (num("per") || 144),
    limit: num("limit") ?? num("per") ?? 144,
  }, await fetchStatusMap());
  return NextResponse.json(data, { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=86400" } });
}
