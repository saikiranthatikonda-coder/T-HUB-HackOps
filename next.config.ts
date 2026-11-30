import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ['@prisma/client'],
  // The Prisma client is generated into src/ rather than node_modules, so its native query
  // engine must be named for the serverless bundle or a hosted deploy cannot reach the DB.
  outputFileTracingIncludes: {
    '/**': ['./src/generated/prisma/**/*.node', './src/generated/prisma/schema.prisma'],
  },
  /**
   * The dev SQLite database and the local object store live inside the project, so the
   * dev file-watcher would otherwise treat every write (an audit row, an upload) as a
   * source change — recompile, re-render, write again. Exclude them from the watcher.
   */
  webpack: (config, { dev }) => {
    if (dev) {
      config.watchOptions = {
        ...config.watchOptions,
        ignored: [
          '**/node_modules/**',
          '**/.git/**',
          '**/.next/**',
          '**/.storage/**',
          '**/.toolchain/**',
          '**/prisma/*.db',
          '**/prisma/*.db-journal',
          '**/*.db',
          '**/*.db-journal',
        ],
      }
    }
    return config
  },
  experimental: {
    // Server Actions carry every mutation in this app; keep the body limit generous
    // enough for artifact uploads but bounded (see MAX_UPLOAD_BYTES).
    serverActions: { bodySizeLimit: '25mb' },
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-DNS-Prefetch-Control', value: 'off' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(self), microphone=(), geolocation=()',
          },
        ],
      },
    ]
  },
}

export default nextConfig
