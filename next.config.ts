import type { NextConfig } from "next";
const pages = process.env.NEXT_PUBLIC_GITHUB_PAGES === "true";
const amplify = process.env.AMPLIFY_STATIC_EXPORT === "true";
const nextConfig: NextConfig = {
  poweredByHeader: false,
  ...(amplify ? { output: "export", trailingSlash: true } : {}),
  ...(pages ? { output: "export", basePath: "/ryte-people-fe", trailingSlash: true } : {}),
};
export default nextConfig;
