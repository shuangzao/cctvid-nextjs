import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const hasCode = url.searchParams.has("code");
  return NextResponse.json({
    ok: true,
    message: hasCode
      ? "TikTok authorization received. You can close this page."
      : "TikTok callback endpoint is ready.",
  });
}
