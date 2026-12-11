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
