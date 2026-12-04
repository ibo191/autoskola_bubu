import type { APIRoute } from 'astro';
export const prerender = false;
// Keep preselection, source and campaign parameters intact on the evergreen URL.
export const GET: APIRoute = ({ url, redirect }) => redirect(`/motorky${url.search}`, 301);
