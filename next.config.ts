import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

// Let phones/tablets on the same Wi-Fi open the dev server (http://<this-pc-ip>:3000).
const lanAddresses = Object.values(networkInterfaces())
  .flat()
  .filter((a) => a && a.family === "IPv4" && !a.internal)
  .map((a) => a!.address);

const nextConfig: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  allowedDevOrigins: lanAddresses,
};

export default nextConfig;
