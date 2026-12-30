import type { APIRoute } from 'astro';
export const prerender = true;
import { robotsText } from '../lib/indexing';
export const GET: APIRoute = () =>
  new Response(robotsText(process.env), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
