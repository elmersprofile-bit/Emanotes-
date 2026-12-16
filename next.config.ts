import type { NextConfig } from "next";
import { withWeglot } from "@weglot/translate-react/next";

// GitHub Pages project sites live under /<repo>. Leave this empty for root hosts.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH?.replace(/\/+$/, "") ?? "";

const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  trailingSlash: true,
  ...(basePath ? { basePath } : {}),
};

export default async function config(): Promise<NextConfig> {
  return process.env.WEGLOT_API_KEY
    ? await withWeglot(nextConfig, { sourceRoot: "./src" })
    : nextConfig;
}
