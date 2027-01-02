import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The floating development badge covers the mobile Home tab.
  devIndicators: false,
  transpilePackages: [
    "@herbal/config",
    "@herbal/shared",
    "@herbal/types",
    "@herbal/validations",
  ],
  async redirects() {
    return [
      {
        source: "/",
        destination: "/dashboard",
        permanent: false,
      },
    ];
  },
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
