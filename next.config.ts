import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants';

export default function createNextConfig(phase: string): NextConfig {
  return {
    distDir: phase === PHASE_DEVELOPMENT_SERVER ? '.next-dev' : '.next',
    reactStrictMode: true,
    eslint: {
      ignoreDuringBuilds: true,
    },
    typescript: {
      ignoreBuildErrors: false,
    },
    // Allow access to remote image placeholder.
    images: {
      remotePatterns: [
        {
          protocol: 'https',
          hostname: 'picsum.photos',
          port: '',
          pathname: '/**', // This allows any path under the hostname
        },
      ],
    },
    output: 'standalone',
    outputFileTracingExcludes: {
      '*': [
        '.next-dev/**',
        'public/assets/**',
        'node_modules/@swc/core*/**',
        'node_modules/@esbuild/**',
        'node_modules/typescript/**',
        'node_modules/eslint/**',
        'node_modules/eslint-config-next/**',
        'node_modules/firebase-tools/**',
        'node_modules/@tailwindcss/**',
        'node_modules/tailwindcss/**',
        'node_modules/caniuse-lite/**',
        'node_modules/@types/**',
        'node_modules/sharp/**',
        'node_modules/@img/**',
      ],
    },
    experimental: {
      optimizePackageImports: ['lucide-react', 'motion'],
    },
    webpack: (config, { dev }) => {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      if (dev && process.env.DISABLE_HMR === 'true') {
        config.watchOptions = {
          ignored: /.*/,
        };
      }
      return config;
    },
  };
}
