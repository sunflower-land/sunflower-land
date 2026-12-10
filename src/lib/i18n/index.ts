import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import {
  isLanguageCode,
  LANGUAGE_LOADERS,
  resources,
  type LanguageCode,
} from "lib/i18n/dictionaries/language";

const loading: Partial<Record<LanguageCode, Promise<void>>> = {};

/**
 * Fetches a locale's chunk and adds it to i18next. English is bundled, so it
 * resolves straight away. A failed load is forgotten so it can be retried, and
 * never rejects: the game falls back to English rather than not booting.
 */
export const loadLanguage = (lng: LanguageCode): Promise<void> => {
  if (lng === "en" || i18n.hasResourceBundle(lng, "translation")) {
    return Promise.resolve();
  }

  loading[lng] ??= LANGUAGE_LOADERS[lng]()
    .then((module) => {
      i18n.addResourceBundle(lng, "translation", module.default, true, true);
    })
    .catch((error) => {
      delete loading[lng];
      // eslint-disable-next-line no-console
      console.error(`Failed to load "${lng}" translations`, error);
    });

  return loading[lng];
};

/**
 * Loads the locale, then switches to it and remembers it. Callers that reload
 * the page afterwards get the chunk from the HTTP cache on the next boot.
 */
export const changeLanguage = async (lng: LanguageCode) => {
  localStorage.setItem("language", lng);
  await loadLanguage(lng);
  await i18n.changeLanguage(lng);
  document.documentElement.setAttribute("lang", lng);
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

if (process.env.NODE_ENV !== "metadata") {
  const stored = localStorage.getItem("language");
  let lng: LanguageCode = "en";
  if (isLanguageCode(stored)) {
    lng = stored;
  } else {
    localStorage.setItem("language", lng);
  }

  // LanguageCode values are valid BCP-47 tags ("pt-BR", "zh-CN", …). Without
  // this the document permanently claims to be English while rendering one of
  // the other languages, which is what makes the browser offer to translate
  // the page — and browser translation moves the DOM nodes React tracks.
  // Also lets screen readers pronounce the UI correctly.
  document.documentElement.setAttribute("lang", lng);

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

  i18nReady = loadLanguage(lng);
  prefetchBrowserLanguage(lng);
}

export default i18n;
