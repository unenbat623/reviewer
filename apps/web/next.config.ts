import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // standalone is for the Docker image; it breaks Vercel's own build pipeline
  output: process.env.DOCKER_BUILD ? "standalone" : undefined,
};

export default nextConfig;
