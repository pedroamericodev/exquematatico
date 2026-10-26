import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Imagem Docker enxuta: .next/standalone traz server.js e só o node_modules usado.
  // Na Vercel o adapter empacota as funções; com standalone o build de lá falha com ENOENT
  // em .next/next-server.js.nft.json.
  output: process.env.VERCEL ? undefined : "standalone",
};

export default nextConfig;
