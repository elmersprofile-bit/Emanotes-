import type { NextConfig } from "next";
import { withWeglot } from "@weglot/translate-react/next";

const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  trailingSlash: true,
};

export default async function config(): Promise<NextConfig> {
  return process.env.WEGLOT_API_KEY
    ? await withWeglot(nextConfig, { sourceRoot: "./src" })
    : nextConfig;
}
