import { handle } from './server/api';
import type { Env } from './server/http';

// The Worker runs only for /api/* and /go/* (assets.run_worker_first). Every page is a static asset
// served by Cloudflare without invoking this code, so page views cost no Worker CPU and no D1 reads.
export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(req.url);
    if (pathname.startsWith('/api/') || pathname.startsWith('/go/')) return handle(req, env);
    return env.ASSETS.fetch(req);
  },
} satisfies ExportedHandler<Env>;
