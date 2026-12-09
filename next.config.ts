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
