import type { NextConfig } from "next";

const securityHeaders = [
  {
    key: 'X-DNS-Prefetch-Control',
    value: 'on',
  },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload',
  },
  {
    key: 'X-Frame-Options',
    value: 'SAMEORIGIN',
  },
  {
    key: 'X-Content-Type-Options',
    value: 'nosniff',
  },
  {
    key: 'Referrer-Policy',
    value: 'origin-when-cross-origin',
  },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=()',
  },
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data:",
      "connect-src 'self' http://localhost:4000 https://api.binance.com wss://stream.binance.com wss://stream.binance.com:9443 https://api.coingecko.com https://*.neon.tech",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; '),
  },
];

const nextConfig: NextConfig = {
  output: 'standalone',
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'lh3.googleusercontent.com', pathname: '/**' },
      { protocol: 'https', hostname: 'avatars.githubusercontent.com', pathname: '/**' },
      { protocol: 'https', hostname: 'pbs.twimg.com', pathname: '/**' },
      { protocol: 'https', hostname: 'platform-lookaside.fbsbx.com', pathname: '/**' },
      { protocol: 'https', hostname: 'cdn.discordapp.com', pathname: '/**' },
    ],
  },
  turbopack: {
    root: '..',
  },
  experimental: {
    // React <ViewTransition>: page changes cross-fade (see app/dashboard/layout.tsx).
    viewTransition: true,
  },
  // There is no dashboard home: send it (and the old connect form) straight to their pages,
  // before any JS loads, instead of a client-side hop with a spinner.
  async redirects() {
    return [
      { source: '/dashboard', destination: '/dashboard/portfolio', permanent: false },
      { source: '/dashboard/integrations/add', has: [{ type: 'query', key: 'type', value: '(?<type>.+)' }], destination: '/dashboard/integrations?add=:type', permanent: false },
      { source: '/dashboard/integrations/add', destination: '/dashboard/integrations', permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: securityHeaders,
      },
    ];
  },
  // API proxy is handled by app/api/[[...path]]/route.ts (runtime, reads env at request time)
  // Rewrites removed - they were build-time and NEXT_PUBLIC_API_URL wasn't available in Docker build
};

export default nextConfig;
