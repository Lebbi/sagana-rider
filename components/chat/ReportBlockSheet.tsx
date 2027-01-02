// APP-125: report a chat or a person, and block or unblock a chat partner.
import { useState } from "react";
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { showSaganaToast } from "@/components/ui/saganaToastConfig";
import { SheetHandle, useSheetDrag } from "@/components/ui/SheetHandle";
import { useColors } from "@/hooks/useColors";
import { useT, type TextKey } from "@/lib/i18n";
import {
  blockChatPartner,
  canSendReport,
  failureText,
  REPORT_NOTE_MAX,
  REPORT_REASONS,
  sendReport,
  unblock,
  type ReportAbout,
  type ReportReason,
} from "@/lib/reportBlockApi";

const REASON_LABELS: Record<ReportReason, TextKey> = {
  abuse: "safety.reasonAbuse",
  sexual: "safety.reasonSexual",
  scam: "safety.reasonScam",
  spam: "safety.reasonSpam",
  private_info: "safety.reasonPrivateInfo",
  other: "safety.reasonOther",
};

const REPORT_TITLES: Record<ReportAbout, TextKey> = {
  chat: "safety.reportChat",
  person: "safety.reportPerson",
};

type Step = "menu" | "block" | "chat" | "person";

type Props = {
  visible: boolean;
  onClose: () => void;
  conversationId: number;
  /** The rider's own block on this person, if any. */
  blockId: number | null;
  onBlockChange: (blockId: number | null) => void;
};

export default function ReportBlockSheet({ visible, onClose, conversationId, blockId, onBlockChange }: Props) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const t = useT();
  const [step, setStep] = useState<Step>("menu");
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<TextKey | null>(null);

  const close = () => {
    if (busy) return;
    reset();
  };
  const reset = () => {
    setStep("menu");
    setReason(null);
    setNote("");
    setError(null);
    onClose();
  };

  const run = async (action: () => Promise<void>, done: { title: TextKey; body?: TextKey }, failed: TextKey) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      reset();
      showSaganaToast({ type: "success", text1: t(done.title), text2: done.body ? t(done.body) : undefined });
    } catch (e) {
      setError(failureText(e, failed));
    } finally {
      setBusy(false);
    }
  };

  const target: ReportAbout | null = step === "chat" || step === "person" ? step : null;

  const send = () => {
    if (!target || !reason) return;
    void run(
      () => sendReport(conversationId, target, reason, note),
      { title: "safety.reportSentTitle", body: "safety.reportSentBody" },
      "safety.reportFailed",
    );
  };
  const block = () => {
    void run(
      async () => onBlockChange(await blockChatPartner(conversationId)),
      { title: "safety.blockedToast" },
      "safety.blockFailed",
    );
  };
  const removeBlock = () => {
    if (!blockId) return;
    void run(
      async () => {
        await unblock(blockId);
        onBlockChange(null);
      },
      { title: "safety.unblockedToast" },
      "safety.unblockFailed",
    );
  };

  const drag = useSheetDrag(close, { visible, canDismiss: !busy });
  const canSend = canSendReport(reason, note) && !busy;
  const title: TextKey = target ? REPORT_TITLES[target] : step === "block" ? "safety.blockTitle" : "safety.menuTitle";

  const row = (label: TextKey, onPress: () => void, color: string = colors.text) => (
    <Pressable
      style={[styles.row, { borderColor: colors.divider }]}
      accessibilityRole="button"
      accessibilityLabel={t(label)}
      accessibilityState={{ disabled: busy }}
      disabled={busy}
      onPress={onPress}
    >
      <Text style={[styles.rowLabel, { color }]}>{t(label)}</Text>
    </Pressable>
  );
  const primary = (label: TextKey, onPress: () => void, enabled: boolean, backgroundColor: string) => (
    <Pressable
      style={[styles.primary, { backgroundColor }, !enabled && styles.disabled]}
      accessibilityRole="button"
      accessibilityLabel={t(label)}
      accessibilityState={{ disabled: !enabled, busy }}
      disabled={!enabled}
      onPress={onPress}
    >
      {busy ? (
        <ActivityIndicator color={colors.white} />
      ) : (
        <Text style={[styles.primaryLabel, { color: colors.white }]}>{t(label)}</Text>
      )}
    </Pressable>
  );

  return (
    <Modal visible={visible} transparent animationType={drag.reduceMotion ? "none" : "slide"} onRequestClose={close}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <Pressable style={styles.dismiss} accessibilityLabel={t("common.close")} onPress={close} />
        <Animated.View
          onLayout={drag.onLayout}
          style={[
            styles.sheet,
            { backgroundColor: colors.card, paddingBottom: Math.max(insets.bottom, 16) },
            drag.sheetStyle,
          ]}
        >
          <SheetHandle panHandlers={drag.panHandlers} />
          <ScrollView keyboardShouldPersistTaps="handled">
            <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
              {t(title)}
            </Text>

            {target ? (
              <>
                <Text style={[styles.hint, { color: colors.textMuted }]}>{t("safety.reportHint")}</Text>
                {REPORT_REASONS.map((item) => {
                  const selected = reason === item;
                  return (
                    <Pressable
                      key={item}
                      style={[styles.row, { borderColor: selected ? colors.success : colors.divider }]}
                      accessibilityRole="radio"
                      accessibilityLabel={t(REASON_LABELS[item])}
                      accessibilityState={{ selected }}
                      onPress={() => setReason(item)}
                    >
                      <Text style={[styles.rowLabel, { color: colors.text }]}>{t(REASON_LABELS[item])}</Text>
                    </Pressable>
                  );
                })}
                <TextInput
                  style={[styles.note, { borderColor: colors.divider, color: colors.text }]}
                  placeholder={t(reason === "other" ? "safety.noteRequired" : "safety.noteOptional")}
                  placeholderTextColor={colors.textMuted}
                  accessibilityLabel={t("safety.noteLabel")}
                  multiline
                  maxLength={REPORT_NOTE_MAX}
                  value={note}
                  onChangeText={setNote}
                />
              </>
            ) : step === "block" ? (
              <Text style={[styles.hint, { color: colors.textMuted }]}>{t("safety.blockBody")}</Text>
            ) : (
              <View style={styles.menu}>
                {row("safety.reportChat", () => setStep("chat"))}
                {row("safety.reportPerson", () => setStep("person"))}
                {blockId
                  ? row("safety.unblock", removeBlock)
                  : row("safety.block", () => setStep("block"), colors.error)}
              </View>
            )}

            {error ? (
              <Text style={[styles.error, { color: colors.error }]} accessibilityLiveRegion="polite">
                {t(error)}
              </Text>
            ) : null}

            {target ? primary("safety.sendReport", send, canSend, colors.success) : null}
            {!target && step === "block" ? primary("safety.block", block, !busy, colors.error) : null}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.4)" },
  dismiss: { flex: 1 },
  sheet: {
    maxHeight: "85%",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 4, // SheetHandle adds the top space
  },
  title: { fontSize: 18, fontWeight: "700" },
  hint: { fontSize: 14, lineHeight: 20, marginTop: 4, marginBottom: 12 },
  menu: { marginTop: 12 },
  row: { borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 14, minHeight: 48, justifyContent: "center", marginBottom: 8 },
  rowLabel: { fontSize: 15, paddingVertical: 10 },
  note: { borderWidth: 1, borderRadius: 12, minHeight: 84, padding: 12, marginTop: 4, fontSize: 15, textAlignVertical: "top" },
  error: { fontSize: 14, marginTop: 10 },
  primary: { minHeight: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", marginTop: 14 },
  disabled: { opacity: 0.5 },
  primaryLabel: { fontSize: 16, fontWeight: "700" },
});
