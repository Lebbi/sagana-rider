import { getLanguage } from "./i18n";

/** Locale for dates shown to the user, so month names follow the app language. */
export const dateLocale = () => (getLanguage() === "tl" ? "fil-PH" : "en-US");
