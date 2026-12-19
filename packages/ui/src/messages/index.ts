/**
 * The English of the words `@hey/ui` draws (multi-language phase 1, 2026-12-19): the `states`, `statesClient` and `ui`
 * namespaces of the web app's catalogue (`apps/web/src/i18n/en`), kept here so the public tree, which holds this package
 * and not the app, renders and tests these components in English too (`packages/ui/testing/next-intl.ts`). The other
 * languages translate them in `apps/web/src/i18n/messages/<locale>.json` like every other namespace.
 */
import { states } from './states';
import { statesClient } from './statesClient';
import { ui } from './ui';

export { states, statesClient, ui };

export const uiEnglish = { states, statesClient, ui };
