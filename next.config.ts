import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  async rewrites() {
    // Player existing memakai /proxy/?url=... ; di Next.js diteruskan ke
    // route handler /api/proxy (query ikut terbawa).
    return [{ source: "/proxy", destination: "/api/proxy" }, { source: "/proxy/", destination: "/api/proxy" }];
  },
  async headers() {
    return [{ source: "/(.*)", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "geolocation=(self), autoplay=(self), fullscreen=(self)" },
    ]}];
  },
};
export default nextConfig;
