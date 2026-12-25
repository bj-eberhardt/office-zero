import type { Language } from '#lib/core/types';
import de from './locales/de.json';
import en from './locales/en.json';

export const debugMessages = { de, en } satisfies Record<Language, typeof en>;
