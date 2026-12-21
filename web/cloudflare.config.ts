// Declares the site Worker, its D1/R2 bindings, Access settings, and cache service Worker.
import { bindings, defineConfig, defineWorker } from 'cf/config';
import { createWorkersResponseStoreServiceBindingConfig } from '@vinext/cloudflare/cache/config';

const responseStore = await createWorkersResponseStoreServiceBindingConfig({
  worker: {
    name: 'financial-portfolio-site-response-store',
    compatibilityDate: '2026-10-19',
    compatibilityFlags: ['nodejs_compat'],
  },
  bucket: 'financial-portfolio-site-response-store-cache-bodies',
});

export const responseStoreServiceBinding = responseStore.serviceBindingWorker;

export default defineConfig({
  worker: defineWorker({
    ...responseStore.applicationWorker,
    name: 'financial-portfolio-site',
    entrypoint: 'vinext/server/fetch-handler',
    compatibilityDate: '2026-10-19',
    compatibilityFlags: ['nodejs_compat'],
    assets: {
      notFoundHandling: 'none',
    },
    env: {
      ...responseStore.applicationWorker.env,
      ASSETS: bindings.assets(),
      DB: bindings.d1({
        name: 'financial-portfolio-site-db',
        id: '53b5574e-cc55-4bcd-8457-1b541d0aeff1',
      }),
      PRIVATE_BUCKET: bindings.r2({ name: 'financial-portfolio-site-private' }),
      PUBLIC_BUCKET: bindings.r2({ name: 'financial-portfolio-site-public' }),
      PORTFOLIO_ADMIN: { type: 'text', value: '1' },
      PORTFOLIO_DATA_SOURCE: { type: 'text', value: 'cloudflare' },
      SITE_MODE: { type: 'text', value: 'preview' },
      // Cloudflare Access verifies admins; the audience tag comes from the Access application.
      ACCESS_TEAM_DOMAIN: { type: 'text', value: 'snowy-paper-fde1.cloudflareaccess.com' },
      ACCESS_AUD: { type: 'secret' },
      SITE_URL: { type: 'secret' },
      ADMIN_ORIGIN: { type: 'secret' },
    },
  }),
});
