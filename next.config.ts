import type { NextConfig } from "next";

import "./scripts/bike/build.cjs";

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
          return [{source:"/bike/v41/:part*",headers:[{key:"Cache-Control",value:"public, max-age=31536000, immutable"}]}];
        },
        async rewrites() {
          return [
            {source:"/bike",destination:"/bike/index.html"},
            {source:"/bike/:ride([a-z0-9-]+)",destination:"/bike/:ride/index.html"},
            {source:"/bike/:ride([a-z0-9-]+)/:stage(ready|done)",destination:"/bike/:ride/:stage/index.html"},
          ];
        },
        async redirects() {
          return [
            // 暫時下架：騎進日南（/bike、/cycling）與日南小旅行（app/_guide）。恢復時移除下面三行；
            // GitHub Pages 匯出由 scripts/bike/pages.cjs 的 PUBLISHED 控制。
            {source:"/bike/:path*",destination:"/explore",permanent:false},
            {source:"/cycling/:path*",destination:"/explore",permanent:false},
            {source:"/guide",destination:"/visit",permanent:false},
            {source:"/bike/classic.html",destination:"/bike",permanent:false},
            // 暫時下架：騎進臺中（開關在 scripts/bike/build.cjs）與日南九里研究（app/_research）。恢復時一併移除。
            {source:"/bike/:page(taichung|tools|field)",destination:"/bike",permanent:false},
            {source:"/bike/:ride(tc-[a-z0-9-]+)/:stage(ready|done)?",destination:"/bike",permanent:false},
            // 暫時下架：火炎山模擬騎乘（開關在 public/bike/rider.js）。
            {source:"/bike/r05",destination:"/bike",permanent:false},
            {source:"/bike/r05/index.html",destination:"/bike",permanent:false},
            {source:"/research",destination:"/explore",permanent:false},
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
