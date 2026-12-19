/** `next-intl/server` as a unit test of this package sees it in the public tree: English from `../src/messages`. */
import { createFormatter } from 'next-intl-real';

import { uiEnglish } from '../src/messages';
import { englishTranslator } from './next-intl';

type NamespaceArg = string | { namespace?: string; locale?: string } | undefined;
const namespaceOf = (arg: NamespaceArg) => (typeof arg === 'string' ? arg : arg?.namespace);

export const getTranslations = async (arg?: NamespaceArg) => englishTranslator(namespaceOf(arg));
export const getLocale = async () => 'en';
export const getMessages = async () => uiEnglish;
export const getTimeZone = async () => 'UTC';
export const getNow = async () => new Date();
export const getFormatter = async () => createFormatter({ locale: 'en', timeZone: 'UTC' });
export const getRequestConfig = <T,>(config: T) => config;
export const setRequestLocale = () => undefined;
