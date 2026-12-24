import { NextRequest, NextResponse } from "next/server";
import { byId, kategoriLabel } from "@/src/domain/camera";

export const runtime = "edge";

// Fallback thumbnail dari Vercel Function (gratis): placeholder bermerek
// per kamera bila frame asli di CDN statis Vercel (/thumbs/{id}.jpg)
// belum tersedia, supaya kartu tidak pernah kotak kosong.
const PALETTES: Record<string, [string, string]> = {
  pemerintah: ["#1b4332", "#2d6a4f"],
  tol: ["#14213d", "#1d4e89"],
  media: ["#3a0ca3", "#7209b7"],
  kampus: ["#5f0f40", "#9a031e"],
};
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id") || "";
  const cam = byId.get(id);
  const [a, b] = PALETTES[cam?.kategori || ""] || ["#212121", "#424242"];
  const rawTitle = cam?.nama || "CCTVID";
  const title = esc(rawTitle.length > 42 ? rawTitle.slice(0, 41) + "…" : rawTitle);
  const sub = esc(cam ? `${cam.wilayah} · ${kategoriLabel[cam.kategori] || cam.kategori}` : "Kamera publik");
  const initial = esc((cam?.wilayah || "C").replace(/^(Kab\.|Kota)\s+/i, "").charAt(0).toUpperCase());
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
<rect width="640" height="360" fill="url(#g)"/>
<circle cx="320" cy="150" r="52" fill="rgba(255,255,255,.16)"/>
<text x="320" y="172" font-family="Arial,sans-serif" font-size="56" font-weight="700" fill="#fff" text-anchor="middle">${initial}</text>
<text x="320" y="252" font-family="Arial,sans-serif" font-size="25" font-weight="700" fill="#fff" text-anchor="middle">${title}</text>
<text x="320" y="288" font-family="Arial,sans-serif" font-size="20" fill="rgba(255,255,255,.82)" text-anchor="middle">${sub}</text>
</svg>`;
  return new NextResponse(svg, {
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800",
    },
  });
}
