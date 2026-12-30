// The language switch on the login and sign-up screens, for people who have no profile to change it in yet (APP-159).

import { StyleSheet, Text, type ViewStyle } from "react-native";

import { SaganaPressable } from "@/components/ui/SaganaPressable";
import { buyerLoginDesign as d, manrope } from "@/constants/buyerLoginDesign";
import { getLanguage, LANGUAGES, setLanguage, useT } from "@/lib/i18n";

/** Shows the other language's name; tapping it switches the app to that language. */
export function LanguageLink({ style }: { style?: ViewStyle }) {
  const t = useT();
  const other = LANGUAGES.find(({ id }) => id !== getLanguage()) ?? LANGUAGES[0];
  return (
    <SaganaPressable
      style={style ? [styles.link, style] : styles.link}
      onPress={() => setLanguage(other.id)}
      accessibilityRole="button"
      accessibilityLabel={t("login.switchLanguage", { language: other.label })}
    >
      <Text style={styles.text}>{other.label}</Text>
    </SaganaPressable>
  );
}

const styles = StyleSheet.create({
  link: {
    minWidth: 48,
    minHeight: 48,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    fontFamily: manrope.semiBold,
    fontSize: 14,
    color: d.primary,
    textDecorationLine: "underline",
  },
});
