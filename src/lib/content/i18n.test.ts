import { describe, expect, it } from 'vitest';
import { simulationErrorCodes } from '#lib/core/types';
import { sourceErrorText, t, translations } from './i18n';
import expected from '../../../tests/fixtures/translation-expectations.json';

describe('UI translations', () => {
  it('includes every translation key in every language', () => {
    const keys = [...new Set(Object.values(translations).flatMap((messages) => Object.keys(messages)))];
    const missing = Object.entries(translations).flatMap(([language, messages]) =>
      keys.filter((key) => !Object.hasOwn(messages, key)).map((key) => `${language}: ${key}`)
    );

    expect(missing, `Missing translation keys:\n${missing.map((entry) => `- ${entry}`).join('\n')}`).toEqual([]);
  });

  it('ships nonempty messages with matching placeholders in both languages', () => {
    for (const [key, german] of Object.entries(translations.de)) {
      const english = translations.en[key as keyof typeof translations.en];
      expect(german.trim(), key).not.toBe('');
      expect(english.trim(), key).not.toBe('');
      const placeholders = (message: string) => [...new Set(message.match(/\{[a-zA-Z]\w*\}/g))].sort();
      expect(placeholders(german), key).toEqual(placeholders(english));
    }
  });

  it.each(['de', 'en'] as const)('translates source errors with and without a token in %s', (language) => {
    const error = { code: 'unknown-command', line: 2 } as const;

    expect(sourceErrorText(language, error)).toBe(expected[language].sourceError);
    expect(sourceErrorText(language, { ...error, token: '{line}' })).toBe(expected[language].sourceErrorWithToken);
  });

  it('provides a message for every simulation error', () => {
    for (const code of simulationErrorCodes) {
      expect(t('de', `feedback.${code}`)).toBeTruthy();
      expect(t('en', `feedback.${code}`)).toBeTruthy();
    }
  });
});
