export interface LocaleProfile {
  /** Locale display name */
  name: string;
  /** Translation messages object */
  messages: Record<string, unknown>;
  /** Language tag (ISO 639-1 + ISO 3166-1) */
  langTag: string;
  /** Text direction: "ltr" | "rtl" */
  direction: "ltr" | "rtl";
  /** Label shown in language switcher */
  label?: string;
}

export interface I18nConfig {
  /** Supported locales */
  supportedLocales: readonly string[];
  /** Default locale */
  defaultLocale: string;
  /** Locale profile mapping */
  localeProfiles: Record<string, LocaleProfile>;
  /** Locale-to-name mapping */
  localesToNames: Record<string, string>;
}

/**
 * Recursive structural contract for locale message dictionaries so
 * TypeScript checks key parity at compile time.
 */
export type DeepStringRecord<T> = {
  readonly [K in keyof T]: T[K] extends string
    ? string
    : DeepStringRecord<T[K]>;
};
