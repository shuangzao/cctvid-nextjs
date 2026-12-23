import { NextRequest, NextResponse } from "next/server";
import { cameraRepository } from "@/src/infrastructure/camera-repository";
export const runtime = "edge";
// Cuaca Open-Meteo tanpa key, cache Edge Vercel 45 menit (gratis).
export async function GET(req: NextRequest) {
  const wilayah = req.nextUrl.searchParams.get("wilayah") || "";
  const ref = cameraRepository.all().find((c) => c.wilayah === wilayah && c.lat != null);
  if (!ref) return NextResponse.json({ ok: false }, { status: 404 });
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${ref.lat}&longitude=${ref.lng}&current=temperature_2m,weather_code,wind_speed_10m&timezone=Asia%2FJakarta`;
    const res = await fetch(url, { next: { revalidate: 2700 } });
    const data = await res.json();
    return NextResponse.json({ ok: true, wilayah, current: data.current ?? null, source: "Open-Meteo" },
      { headers: { "Cache-Control": "public, s-maxage=2700, stale-while-revalidate=86400" } });
  } catch { return NextResponse.json({ ok: false }, { status: 502 }); }
}
