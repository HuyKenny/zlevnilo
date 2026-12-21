// @ts-check
import { defineConfig } from 'astro/config';
import preact from '@astrojs/preact';

// Every page is prerendered to plain files in dist/. The dynamic parts (/api/*, /go/*) are a separate
// hand-written Worker (src/worker.ts) with D1; it never renders HTML, so page views cost nothing.
export default defineConfig({
  site: 'https://zlevnilo.cz',
  output: 'static',
  trailingSlash: 'always',
  build: { inlineStylesheets: 'always', format: 'directory' },
  integrations: [preact()],
  devToolbar: { enabled: false },
});
