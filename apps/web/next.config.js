/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Compile the in-repo shared package's TypeScript source on the fly.
  transpilePackages: ["@tradebridge/shared"],
};

module.exports = nextConfig;
