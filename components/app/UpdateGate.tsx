import { usePathname } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, AppState, BackHandler, Linking, Modal, ScrollView, StyleSheet, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppVersion } from "@/components/app/AppVersion";
import { SaganaPressable } from "@/components/ui/SaganaPressable";
import { fontFamily } from "@/constants/FontTheme";
import { MaterialIcons } from "@/constants/IconTheme";
import { ACTIVE_STATUSES } from "@/context/AutoAcceptContext";
import { useUser } from "@/context/UserContext";
import { useColors } from "@/hooks/useColors";
import { checkForRequiredUpdate, setUpdateScreenOpen } from "@/lib/appVersion";
import { useT } from "@/lib/i18n";
import { getRiderOrders } from "@/lib/riderOrdersApi";

/** The only screens it may cover: Home and login, never a delivery, chat or form. */
const REST_SCREENS = ["/tabs", "/login"];

/** A rider can be on Home with a delivery under way. If the orders can't be read, assume there is one. */
async function isDelivering(): Promise<boolean> {
  try {
    return (await getRiderOrders()).some((order) => ACTIVE_STATUSES.includes(order.status));
  } catch {
    return true;
  }
}

/**
 * Full "please update" screen for a version below the server's minimum (APP-161). It lies over the app, which
 * stays mounted, so the login and anything unsent are kept.
 */
export function UpdateGate() {
  const atRest = REST_SCREENS.includes(usePathname());
  const [link, setLink] = useState<string | null>(null);
  const signedIn = useUser().user !== null;

  useEffect(() => {
    if (!atRest) return;
    let left = false;
    const check = async () => {
      const required = await checkForRequiredUpdate("rider");
      const wait = required !== null && signedIn && (await isDelivering());
      if (!left) setLink(wait ? null : required);
    };
    void check();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void check();
    });
    return () => {
      left = true;
      subscription.remove();
      setLink(null);
    };
  }, [atRest, signedIn]);

  // Auto-accept must not take a new delivery behind the screen.
  useEffect(() => setUpdateScreenOpen(link !== null), [link]);

  return link ? <UpdateScreen link={link} /> : null;
}

function UpdateScreen({ link }: { link: string }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const t = useT();
  const open = () => Linking.openURL(link).catch(() => Alert.alert(t("updateGate.openFailed"), link));

  return (
    <Modal visible onRequestClose={() => BackHandler.exitApp()}>
      <ScrollView
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}
      >
        <MaterialIcons name="system-update" size={56} color={colors.primary} />
        <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
          {t("updateGate.title")}
        </Text>
        <Text style={[styles.body, { color: colors.textSecondary }]}>{t("updateGate.body")}</Text>
        <SaganaPressable
          style={[styles.button, { backgroundColor: colors.primary }]}
          onPress={open}
          accessibilityRole="button"
          accessibilityLabel={t("updateGate.button")}
        >
          <Text style={[styles.buttonText, { color: colors.onPrimary }]}>{t("updateGate.button")}</Text>
        </SaganaPressable>
        <AppVersion />
      </ScrollView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 24, gap: 16 },
  title: { fontSize: 24, lineHeight: 32, fontFamily: fontFamily.bold, textAlign: "center" },
  body: { fontSize: 16, lineHeight: 24, fontFamily: fontFamily.regular, textAlign: "center" },
  button: {
    alignSelf: "stretch",
    minHeight: 52,
    marginTop: 8,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { fontSize: 16, lineHeight: 22, fontFamily: fontFamily.bold, textAlign: "center" },
});
