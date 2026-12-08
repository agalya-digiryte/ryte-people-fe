import type { NextConfig } from "next";
const pages = process.env.NEXT_PUBLIC_GITHUB_PAGES === "true";
const nextConfig: NextConfig = {
  poweredByHeader: false,
  ...(pages ? { output: "export", basePath: "/ryte-people-fe", trailingSlash: true } : {}),
};
export default nextConfig;
