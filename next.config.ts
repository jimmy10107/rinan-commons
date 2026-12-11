import type { NextConfig } from "next";

const isGitHubPages = process.env.GITHUB_PAGES === "true";

const nextConfig: NextConfig = {
  ...(isGitHubPages
    ? {
        output: "export" as const,
        basePath: "/rinan-commons",
        assetPrefix: "/rinan-commons",
        trailingSlash: true,
        images: { unoptimized: true },
      }
    : {
        // LINE's LIFF endpoint is /library/. Keep that URL untouched until
        // liff.init() finishes; retain the site's usual redirects elsewhere.
        skipTrailingSlashRedirect: true,
        async headers() {
          // 數據牆後台：不能被別的網站用 iframe 包住、不帶來源網址、不快取、不給搜尋引擎收錄
          const adminHeaders = [
            { key: "X-Frame-Options", value: "DENY" },
            { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
            { key: "Referrer-Policy", value: "no-referrer" },
            { key: "X-Content-Type-Options", value: "nosniff" },
            { key: "Cache-Control", value: "no-store, max-age=0" },
            { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
            { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          ];
          return [
            { source: "/admin", headers: adminHeaders },
            { source: "/admin/:path*", headers: adminHeaders },
          ];
        },
        async redirects() {
          return [
            {
              // 場地預約已從測試路徑 /booking/test 正式上架到 /booking；
              // 舊信件裡的審核連結（/booking/test/review?t=…）會一併轉過去，查詢參數保留。
              source: "/booking/test/:path*",
              destination: "/booking/:path*",
              permanent: false,
            },
            {
              // The end anchor excludes /library/ even though custom redirects
              // otherwise also match an optional trailing slash.
              source: "/:path(library$)",
              destination: "/library/",
              permanent: true,
            },
            {
              source: "/:path((?!library/$).+)/",
              destination: "/:path",
              permanent: true,
            },
          ];
        },
      }),
};

export default nextConfig;
