import { StyleSheet, Text } from "react-native";

import { fontFamily } from "@/constants/FontTheme";
import { useColors } from "@/hooks/useColors";
import { installedVersion, shortUpdateId } from "@/lib/appVersion";
import { useT } from "@/lib/i18n";

/** "Version 1.1.0 · Update a1b2c3d4", for a tester to read out or screenshot (APP-160). */
export function AppVersion() {
  const colors = useColors();
  const t = useT();
  const line = (update: string | null) =>
    `${t("appVersion.version", { version: installedVersion ?? "?" })} · ${
      update ? t("appVersion.update", { id: update }) : t("appVersion.noUpdate")
    }`;
  return (
    <Text
      selectable
      style={[styles.text, { color: colors.textSecondary }]}
      // Spaced out so a screen reader says the ID letter by letter.
      accessibilityLabel={line(shortUpdateId && shortUpdateId.split("").join(" "))}
    >
      {line(shortUpdateId)}
    </Text>
  );
}

const styles = StyleSheet.create({
  text: { fontSize: 14, lineHeight: 20, fontFamily: fontFamily.regular, textAlign: "center", padding: 16 },
});
