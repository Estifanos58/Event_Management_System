import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  allowedDevOrigins: ["*.run.app", "*.googleusercontent.com", "localhost", "127.0.0.1"],
};

export default nextConfig;
