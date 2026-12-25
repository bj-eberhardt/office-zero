import type { Language, OpCode } from '#lib/core/types';
import { commandLabels } from '#lib/core/types';
import type { ProgramTextError } from '#lib/core/programText';
import de from './locales/de.json';
import en from './locales/en.json';

export const translations = { de: de.messages, en: en.messages } satisfies Record<Language, typeof en.messages>;

type MessageKey = keyof typeof en.messages;
type MessageParameters = Readonly<Record<string, string | number>>;

export function t(language: Language, key: MessageKey, parameters: MessageParameters = {}): string {
  return translations[language][key].replace(/\{([a-zA-Z]\w*)\}/g, (_, name: string) => {
    if (!Object.hasOwn(parameters, name)) throw new Error(`Missing parameter ${name} for message ${key}`);
    return String(parameters[name]);
  });
}

export function sourceErrorText(language: Language, error: ProgramTextError): string {
  const reason = t(language, `sourceError.${error.code}`);
  return error.token
    ? t(language, 'sourceErrorAtLineWithToken', { line: error.line, reason, token: error.token })
    : t(language, 'sourceErrorAtLine', { line: error.line, reason });
}

export function labelFor(op: OpCode): string {
  return commandLabels[op];
}

export function descriptionKey(op: OpCode): `${OpCode}Description` {
  return `${op}Description`;
}

export function descriptionFor(language: Language, op: OpCode): string {
  return t(language, descriptionKey(op));
}
