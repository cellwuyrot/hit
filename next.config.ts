import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
];

const nextConfig: NextConfig = {
  compress: true,
  outputFileTracingRoot: process.cwd(),
  turbopack: { root: process.cwd() },
  rewrites: async () => [{ source: "/uploads/:path*", destination: "/api/uploads/:path*" }],
  headers: async () => [
    {
      source: "/(.*)",
      headers: securityHeaders,
    },
    {
      source: "/:path((?!(?:api/)?uploads/).*)\\.png",
      headers: [
        { key: "Cache-Control", value: "public, max-age=2592000" },
      ],
    },
    {
      source: "/:path((?!(?:api/)?uploads/).*)\\.jpg",
      headers: [
        { key: "Cache-Control", value: "public, max-age=2592000" },
      ],
    },
    {
      source: "/:path((?!(?:api/)?uploads/).*)\\.webp",
      headers: [
        { key: "Cache-Control", value: "public, max-age=2592000" },
      ],
    },
    {
      source: "/:path((?!(?:api/)?uploads/).*)\\.svg",
      headers: [
        { key: "Cache-Control", value: "public, max-age=2592000" },
      ],
    },
  ],
};

export default nextConfig;
