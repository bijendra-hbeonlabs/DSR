/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  devIndicators: false,
  // Allow the server IP in dev mode
  allowedDevOrigins: ['66.116.227.217', 'localhost'],

  // Rewrite proxy: forwards /api/* → backend on port 5002
  // Used as a fallback when NEXT_PUBLIC_API_URL is not set (local dev)
  // In production, client-side code uses NEXT_PUBLIC_API_URL directly.
  async rewrites() {
    const backendPort = process.env.BACKEND_PORT || 5002;
    return [
      {
        source: '/api/:path*',
        destination: `http://127.0.0.1:${backendPort}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
