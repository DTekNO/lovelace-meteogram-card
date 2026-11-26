import enLocaleJson from "./translations/en.json";

type LocaleData = Record<string, string>;

// en.json's inferred literal type has no string index signature; widen it once here
// so every consumer below (the cache, the ?? fallback, loadLocale's no-loader case) sees
// plain LocaleData instead of repeating the cast.
const enLocale: LocaleData = enLocaleJson;

/**
 * Every code except "en" is loaded on demand via dynamic import(), so each
 * becomes its own chunk in the code-split (ZIP) build instead of being
 * inlined into the single bundled file for every user regardless of locale.
 * English stays a static import: it is the fallback text already hardcoded
 * at nearly every call site, so it must be available with zero latency.
 */
const LOCALE_LOADERS: Record<string, () => Promise<{ default: LocaleData }>> = {
    nb: () => import("./translations/nb.json"),
    es: () => import("./translations/es.json"),
    it: () => import("./translations/it.json"),
    da: () => import("./translations/da.json"),
    de: () => import("./translations/de.json"),
    fr: () => import("./translations/fr.json"),
    hr: () => import("./translations/hr.json"),
    nl: () => import("./translations/nl.json"),
    pl: () => import("./translations/pl.json"),
    cs: () => import("./translations/cs.json"),
    uk: () => import("./translations/uk.json"),
    sv: () => import("./translations/sv.json"),
};

const localeCache = new Map<string, LocaleData>([["en", enLocale]]);
const localeLoading = new Map<string, Promise<LocaleData>>();

// Matches the pre-chunking lookup: first configured code the language starts with, else English.
function resolveLocaleCode(lang?: string): string {
    const lower = (lang || "en").toLowerCase();
    if (lower.startsWith("en")) return "en";
    return Object.keys(LOCALE_LOADERS).find((code) => lower.startsWith(code)) || "en";
}

function loadLocale(code: string): Promise<LocaleData> {
    const cached = localeCache.get(code);
    if (cached) return Promise.resolve(cached);

    let pending = localeLoading.get(code);
    if (!pending) {
        const loader = LOCALE_LOADERS[code];
        pending = loader
            ? loader().then((mod) => {
                localeCache.set(code, mod.default);
                localeLoading.delete(code);
                return mod.default;
            })
            : Promise.resolve(enLocale);
        localeLoading.set(code, pending);
    }
    return pending;
}

/**
 * Call once `hass` is available and whenever its language changes, so the
 * matching chunk starts loading as early as possible. Resolves immediately
 * for English or once a locale is already cached; the caller decides what to
 * do once it resolves (re-render, redraw) since translations.ts owns no UI.
 */
export function ensureTranslations(lang?: string): Promise<void> {
    const code = resolveLocaleCode(lang);
    if (localeCache.has(code)) return Promise.resolve();
    return loadLocale(code).then(() => undefined);
}

export function trnslt(hass: any, key: string, fallback?: string): string {
    // Try hass.localize (used by HA frontend)
    if (hass && typeof hass.localize === "function") {
        const result = hass.localize(key);
        if (result && result !== key) return result;
    }

    // Try hass.resources (used by HA backend)
    if (hass && hass.resources && typeof hass.resources === "object") {
        const lang = hass.language || "en";
        const res = hass.resources[lang]?.[key];
        if (res) return res;
    }

    // Local translation files, lazily chunked. A locale not yet cached falls
    // back to English this call and starts loading in the background so the
    // next render (or an explicit ensureTranslations caller) gets it right.
    const code = resolveLocaleCode(hass && hass.language);
    const data = localeCache.get(code) ?? enLocale;
    if (!localeCache.has(code)) loadLocale(code);

    const localRes = data[key];

    if (localRes) return localRes;
    // Return fallback if provided, otherwise the key
    return fallback !== undefined ? fallback : key;
}
