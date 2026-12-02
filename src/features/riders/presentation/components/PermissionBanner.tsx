import { StyleSheet, Text, View } from "react-native";

import { SaganaPressable } from "@/components/ui/SaganaPressable";
import { fontFamily } from "@/constants/FontTheme";
import { IconTheme, MaterialIcons } from "@/constants/IconTheme";
import { useColors } from "@/hooks/useColors";
import { useT } from "@/lib/i18n";
import type { PermissionBanner as BannerKind } from "@/lib/permissionAsk";

/** Stays on Home while On Duty without notifications or location (RID-50). */
export function PermissionBanner({ kind, onPress }: { kind: Exclude<BannerKind, null>; onPress: () => void }) {
  const colors = useColors();
  const t = useT();
  return (
    <View
      style={[styles.wrap, { backgroundColor: colors.card, borderColor: colors.warning }]}
      accessibilityRole="alert"
    >
      <View style={styles.textRow}>
        <MaterialIcons name={IconTheme.notification} size={20} color={colors.warning} />
        <View style={styles.texts}>
          <Text style={[styles.title, { color: colors.text }]}>{t("permissions.title")}</Text>
          <Text style={[styles.body, { color: colors.textMuted }]}>
            {t(kind === "settings" ? "permissions.settingsBody" : "permissions.body")}
          </Text>
        </View>
      </View>
      <SaganaPressable
        style={[styles.action, { backgroundColor: colors.primary }]}
        onPress={onPress}
        accessibilityRole="button"
      >
        <Text style={styles.actionText}>
          {t(kind === "settings" ? "delivery.openSettings" : "permissions.allow")}
        </Text>
      </SaganaPressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginHorizontal: 14, marginTop: 12, padding: 14, borderRadius: 16, borderWidth: 1.5, gap: 10 },
  textRow: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  texts: { flex: 1, gap: 2 },
  title: { fontSize: 15, fontFamily: fontFamily.bold },
  body: { fontSize: 13, lineHeight: 18, fontFamily: fontFamily.regular },
  action: { minHeight: 44, borderRadius: 10, justifyContent: "center", alignItems: "center", paddingHorizontal: 20 },
  actionText: { fontSize: 14, fontFamily: fontFamily.semiBold, color: "#fff" },
});
