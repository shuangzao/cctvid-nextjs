import { NextRequest, NextResponse } from "next/server";
import { cameras } from "@/lib/cameras";
export const runtime = "edge";
// Vercel Cron gratis: 1x/hari (lihat vercel.json). Opsional CRON_SECRET di env Vercel.
export function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`)
    return NextResponse.json({ ok: false }, { status: 401 });
  return NextResponse.json({ ok: true, cameras: cameras.length, checkedAt: new Date().toISOString() });
}
