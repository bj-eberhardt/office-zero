import { error } from '@sveltejs/kit';
import type { EntryGenerator, PageLoad } from './$types';

export const ssr = true;
export const trailingSlash = 'always';
export const entries: EntryGenerator = () => [{ info: 'datenschutz' }, { info: 'privacy' }];

export const load: PageLoad = ({ params }) => {
  if (params.info === 'datenschutz') return { language: 'de' as const };
  if (params.info === 'privacy') return { language: 'en' as const };
  error(404);
};
