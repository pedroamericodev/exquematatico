import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Imagem Docker enxuta: .next/standalone traz server.js e só o node_modules usado.
  output: "standalone",
};

export default nextConfig;
