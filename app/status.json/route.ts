import { NextResponse } from "next/server";
import { fetchStatusMap } from "@/src/infrastructure/status-repository";
export const runtime = "edge";
export async function GET() {
  const cameras = await fetchStatusMap();
  return NextResponse.json({ cameras }, { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=86400" } });
}
