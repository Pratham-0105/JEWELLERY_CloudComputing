/** @type {import('next').NextConfig} */
const nextConfig = {
  // Required for Docker: bundles all deps into .next/standalone
  output: 'standalone',
  // Allow images from any domain (update with real domains later)
  images: {
    remotePatterns: [],
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: process.env.INTERNAL_BACKEND_URL || 'http://backend:4000/api/:path*',
      },
    ];
  },
};

module.exports = nextConfig;
