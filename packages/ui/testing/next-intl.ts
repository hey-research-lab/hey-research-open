/**
 * next-intl as a unit test of this package sees it in the public tree (multi-language phase 1, 2026-12-19): the real
 * module, with the hooks a component calls answering in English from `../src/messages`, since a test renders with no
 * request and no provider. The public `vitest.config.ts` aliases `next-intl` here and `next-intl-real` to the package
 * itself. (The private tree's own shim, `test-support/next-intl.ts`, answers from the web app's whole catalogue.)
 */
import { createFormatter, createTranslator } from 'next-intl-real';

import { uiEnglish } from '../src/messages';

export * from 'next-intl-real';

const messages = uiEnglish as unknown as Record<string, unknown>;

export function englishTranslator(namespace?: string) {
  return createTranslator({ locale: 'en', messages: messages as never, timeZone: 'UTC', ...(namespace ? { namespace: namespace as never } : {}) });
}

export const useTranslations = (namespace?: string) => englishTranslator(namespace);
export const useLocale = () => 'en';
export const useMessages = () => messages;
export const useTimeZone = () => 'UTC';
export const useNow = () => new Date();
export const useFormatter = () => createFormatter({ locale: 'en', timeZone: 'UTC' });
