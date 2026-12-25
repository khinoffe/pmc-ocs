import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

export default function nextConfig(phase: string): NextConfig {
  const baseConfig: NextConfig = {
    reactStrictMode: true,
    poweredByHeader: false,
    output: "export",
  };

  if (phase === PHASE_DEVELOPMENT_SERVER) {
    return {
      ...baseConfig,
      distDir: ".next-dev",
      experimental: {
        devtoolSegmentExplorer: false,
      },
    };
  }

  return baseConfig;
}
