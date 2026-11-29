// NEXT_PUBLIC_APP_TARGET=mobile (npm run build:mobile) builds the Android/iOS
// bundle: a static export in out/ that Capacitor copies into the native apps.
// It has no server, so: no /api rewrite (NEXT_PUBLIC_API_URL must be the full
// backend URL), no image optimisation, and no web-only pages (*.web.tsx: the
// /path/[id] routes and their server-rendered SEO metadata).
const isMobile = process.env.NEXT_PUBLIC_APP_TARGET === "mobile";

/** @type {import("next").NextConfig} */
const nextConfig = {
  ...(isMobile
    ? { output: "export", trailingSlash: true }
    : {}),
  pageExtensions: isMobile
    ? ["tsx", "ts", "jsx", "js"]
    : ["web.tsx", "web.ts", "tsx", "ts", "jsx", "js"],
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    unoptimized: isMobile,
    remotePatterns: [
      {
        protocol: 'http',
        hostname: 'localhost',
        port: '8002',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'loremflickr.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'picsum.photos',
        pathname: '/**',
      },
    ],
  },
  ...(isMobile ? {} : { rewrites }),
};

async function rewrites() {
    return [
      {
        source: '/api/v1/:path*',
        destination: 'http://localhost:8002/api/v1/:path*',
      },
    ];
}

export default nextConfig;
