import type { APIRoute } from 'astro';
import { USING_SAMPLE } from '@/lib/deals';

// Sample builds (local) disallow everything, so a stray preview can never be indexed.
export const GET: APIRoute = ({ site }) =>
  new Response(
    USING_SAMPLE
      ? 'User-agent: *\nDisallow: /\n'
      : `User-agent: *\nDisallow: /api/\nDisallow: /go/\nDisallow: /ucet/\nDisallow: /moderace/\nDisallow: /hledat/\n\nSitemap: ${new URL('/sitemap.xml', site).href}\n`,
    { headers: { 'content-type': 'text/plain; charset=utf-8' } },
  );
