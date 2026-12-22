// Full pool of running partner banners for the ad slot on pages without a shop/category context, and for the
// visitor's own interests (src/client/ad.ts). One static file, cached by the browser for an hour.
import type { APIRoute } from 'astro';
import { RUNNING, adRow } from '@/lib/ad-pool';

export const GET: APIRoute = () => new Response(JSON.stringify(RUNNING.map(adRow)), { headers: { 'content-type': 'application/json' } });
