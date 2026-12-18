import i18n from "i18next";
import { CONFIG } from "lib/config";
import { initReactI18next } from "react-i18next";
import {
  isLanguageCode,
  LANGUAGE_LOADERS,
  resources,
  type LanguageCode,
} from "lib/i18n/dictionaries/language";

const loading: Partial<Record<LanguageCode, Promise<boolean>>> = {};

/** Storage can throw (quota, privacy modes); never let that stop the game. */
const saveLanguage = (lng: LanguageCode) => {
  try {
    localStorage.setItem("language", lng);
  } catch {
    // The choice just isn't remembered.
  }
};

/**
 * Fetches a locale's chunk and adds it to i18next. English is bundled, so it
 * resolves straight away. Never rejects: resolves false when the load failed
 * (the failure is forgotten so a later call retries), and the game carries on
 * in English rather than not booting.
 */
export const loadLanguage = (lng: LanguageCode): Promise<boolean> => {
  if (lng === "en" || i18n.hasResourceBundle(lng, "translation")) {
    return Promise.resolve(true);
  }

  loading[lng] ??= LANGUAGE_LOADERS[lng]()
    .then((module) => {
      i18n.addResourceBundle(lng, "translation", module.default, true, true);
      return true;
    })
    .catch((error) => {
      delete loading[lng];
      // eslint-disable-next-line no-console
      console.error(`Failed to load "${lng}" translations`, error);
      return false;
    });

  return loading[lng];
};

// LanguageCode values are valid BCP-47 tags ("pt-BR", "zh-CN", …). Without
// this the document permanently claims to be English while rendering one of
// the other languages, which is what makes the browser offer to translate
// the page — and browser translation moves the DOM nodes React tracks.
// Also lets screen readers pronounce the UI correctly.
const setDocumentLanguage = (lng: LanguageCode) =>
  document.documentElement.setAttribute("lang", lng);

/**
 * Remembers the choice, loads the locale, then switches to it. If the load
 * fails the game stays as it is; the saved choice is retried on the next boot.
 * Callers that reload afterwards get the chunk from the HTTP cache.
 */
export const changeLanguage = async (lng: LanguageCode) => {
  saveLanguage(lng);
  if (!(await loadLanguage(lng))) return;

  await i18n.changeLanguage(lng);
  setDocumentLanguage(lng);
};

/**
 * The supported language the browser asks for, if any ("pt-PT" → "pt-BR",
 * "zh-TW" → "zh-CN", "de-AT" → "de").
 */
const getBrowserLanguage = (): LanguageCode | undefined => {
  for (const tag of navigator.languages ?? [navigator.language]) {
    if (isLanguageCode(tag)) return tag;

    const base = tag.split("-")[0].toLowerCase();
    if (base === "pt") return "pt-BR";
    if (base === "zh") return "zh-CN";
    if (isLanguageCode(base)) return base;
  }

  return undefined;
};

/**
 * Warms the cache with the locale the player is most likely to switch to (the
 * browser's), once the game has loaded and the main thread is idle, so picking
 * it in settings is instant.
 */
const prefetchBrowserLanguage = (current: LanguageCode) => {
  const lng = getBrowserLanguage();
  if (!lng || lng === current) return;

  const prefetch = () => void loadLanguage(lng);
  const whenIdle = () =>
    "requestIdleCallback" in window
      ? window.requestIdleCallback(prefetch, { timeout: 30_000 })
      : setTimeout(prefetch, 10_000);

  if (document.readyState === "complete") whenIdle();
  else window.addEventListener("load", whenIdle, { once: true });
};

/**
 * Resolves once the player's language is ready. main.tsx waits for it before
 * importing the app, because many modules call `translate()` at import time.
 */
export let i18nReady: Promise<void> = Promise.resolve();

const BOOT_LANGUAGE_TIMEOUT_MS = 20_000;

/**
 * The language to boot in. Portals are told theirs by the game that opens
 * them (`?language=`), so it has to be known before their modules load.
 */
const getInitialLanguage = (): LanguageCode => {
  if (CONFIG.PORTAL_APP) {
    const requested = new URLSearchParams(window.location.search).get(
      "language",
    );
    if (isLanguageCode(requested)) {
      saveLanguage(requested);
      return requested;
    }
  }

  let stored: string | null = null;
  try {
    stored = localStorage.getItem("language");
  } catch {
    // Unreadable storage: boot in English.
  }
  if (isLanguageCode(stored)) return stored;

  // Replace an unsupported value (e.g. a removed language).
  if (stored !== null) saveLanguage("en");
  return "en";
};

if (process.env.NODE_ENV !== "metadata") {
  const lng = getInitialLanguage();
  setDocumentLanguage(lng);

  i18n.use(initReactI18next).init(
    {
      resources,
      lng,
      fallbackLng: "en",
      // Locales are added with addResourceBundle as they load.
      partialBundledLanguages: true,
      keySeparator: false,
      interpolation: {
        escapeValue: false,
      },
    },
    (err) => {
      // eslint-disable-next-line no-console
      if (err) console.error("Something went wrong loading", err);
    },
  );

  // A stalled request would otherwise hold the game on a blank page. Boot in
  // English instead; the saved choice is retried on the next boot.
  const timeout = new Promise<boolean>((resolve) =>
    setTimeout(() => resolve(false), BOOT_LANGUAGE_TIMEOUT_MS),
  );

  i18nReady = Promise.race([loadLanguage(lng), timeout]).then(
    async (loaded) => {
      if (loaded) return;
      // Switch i18next too, so code that reads i18n.language (prepositions,
      // date formats) matches the English text.
      setDocumentLanguage("en");
      await i18n.changeLanguage("en");
    },
  );
  prefetchBrowserLanguage(lng);
}

export default i18n;
