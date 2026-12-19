import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: [
    "@herbal/config",
    "@herbal/shared",
    "@herbal/types",
    "@herbal/validations",
  ],
  async redirects() {
    return [
      { source: "/leads", destination: "/deals", permanent: false },
      { source: "/leads/new", destination: "/deals/new", permanent: false },
      { source: "/leads/:id", destination: "/deals/:id?source=lead", permanent: false },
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
