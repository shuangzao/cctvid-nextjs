import { NextResponse } from "next/server";
import { cameras } from "@/lib/cameras";
export const runtime = "edge";
export function GET() {
  return NextResponse.json({ ok: true, app: "CCTVID Next.js", cameras: cameras.length,
    audio: cameras.filter(c=>c.audio).length, wilayah: new Set(cameras.map(c=>c.wilayah)).size,
    provinsi: new Set(cameras.map(c=>c.provinsi)).size, time: new Date().toISOString() });
}
