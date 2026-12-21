// Configures the Vinext application and Cloudflare Worker build.
import { defineConfig } from 'vite';
import vinext from 'vinext';
import { cloudflare } from '@cloudflare/vite-plugin';
import { responseStoreServiceBinding } from './cloudflare.config.ts';
import { responseStoreAdapter } from '@vinext/cloudflare/cache/response-store-adapter';
import { createHash } from 'node:crypto';
import { patchCssModules } from 'vite-css-modules';
import path from 'node:path';

export default defineConfig({
  define: {
    'process.env.NEXT_PUBLIC_PORTFOLIO_DATA_SOURCE': JSON.stringify('cloudflare'),
  },
  plugins: [
    {
      // Server builds read Worker bindings; client bundles get a stand-in because browsers
      // cannot load cloudflare:workers and admin client components import the shared art.
      // Match the resolved Node module, not the import text: the `@/` path alias rewrites the
      // specifier before this hook runs, and content.ts imports it relatively.
      name: 'portfolio-runtime-env',
      enforce: 'pre',
      async resolveId(id, importer, options) {
        if (!/runtime-env$/.test(id)) return;
        const resolved = await this.resolve(id, importer, { ...options, skipSelf: true });
        if (resolved?.id !== path.resolve(import.meta.dirname, 'src/lib/runtime-env.ts')) return;
        const file =
          this.environment.config.consumer === 'client'
            ? 'runtime-env.browser.ts'
            : 'runtime-env.cloudflare.ts';
        return path.resolve(import.meta.dirname, 'src/lib', file);
      },
    },
    patchCssModules({ exportMode: 'default' }),
    vinext({
      cache: responseStoreAdapter(),
      nextConfig: {
        pageExtensions: ['admin.tsx', 'admin.ts', 'tsx', 'ts'],
        trailingSlash: true,
        images: { unoptimized: true },
        poweredByHeader: false,
      },
    }),
    cloudflare({
      auxiliaryWorkers: [{ config: responseStoreServiceBinding }],
      viteEnvironment: {
        name: 'rsc',
        childEnvironments: ['ssr'],
      },
    }),
  ],
  resolve: {
    alias: [{ find: 'sharp', replacement: path.resolve(import.meta.dirname, 'empty-stub.js') }],
  },
  build: {
    rolldownOptions: { external: ['cloudflare:workers'] },
  },
  css: {
    modules: {
      generateScopedName(name: string, filename: string) {
        const relativePath = path
          .relative(import.meta.dirname, filename.replace(/\?.*$/, ''))
          .replaceAll('\\', '/');
        return `_${name}_${createHash('sha256').update(relativePath).digest('hex').slice(0, 7)}`;
      },
    },
  },
});
