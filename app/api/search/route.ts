import { NextRequest, NextResponse } from "next/server";
import { listCameras } from "@/src/application/list-cameras";
import { fetchStatusMap } from "@/src/infrastructure/status-repository";
export const runtime = "edge";
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q") || "";
  const data = listCameras({ q, limit: 24 }, await fetchStatusMap());
  return NextResponse.json({ ok: true, cameras: data.cameras, total: data.total },
    { headers: { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=3600" } });
}
