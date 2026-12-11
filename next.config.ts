import type { NextConfig } from "next";

const BACKEND_URL = (process.env.BACKEND_URL ?? "http://localhost:3005").replace(/\/$/, "");

const nextConfig: NextConfig = {
  allowedDevOrigins: ["*.ngrok-free.app", "*.ngrok-free.dev", "*.ngrok.app", "*.ngrok.dev"],
  experimental: {
    // Read / assess calls are synchronous LLM work on the API and can run for minutes.
    proxyTimeout: 10 * 60 * 1000,
  },
  async rewrites() {
    return [{ source: "/api-proxy/:path*", destination: `${BACKEND_URL}/:path*` }];
  },
};

export default nextConfig;
