import type { Handle } from '@sveltejs/kit/hooks';

export const handle: Handle = ({ event, resolve }) => resolve(event, {
  transformPageChunk: ({ html }) => /\/(en|privacy)\/$/.test(event.url.pathname)
    ? html.replace('<html lang="de">', '<html lang="en">')
    : html
});
