"use client";

import { LocaleSwitcher } from "@weglot/translate-react/react";
import { apiLocales, sourceLocale } from "@weglot/translate-react/virtual/config";

function localeLabel(code: string) {
  try {
    return new Intl.DisplayNames([code], { type: "language" }).of(code) || code;
  } catch {
    return code;
  }
}

export function LanguageSwitcher() {
  const targetLocales = Object.keys(apiLocales);
  if (targetLocales.length === 0) return null;

  const locales = [sourceLocale, ...targetLocales].map((code) => ({
    code,
    label: localeLabel(code),
  }));

  return <LocaleSwitcher locales={locales} />;
}
