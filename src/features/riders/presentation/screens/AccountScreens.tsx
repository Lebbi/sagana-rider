// APP-118 Change password, APP-120 My reports and APP-125 Blocked people for the Rider app. Routes in app/account/.
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { showSaganaToast } from "@/components/ui/saganaToastConfig";
import { fontTheme } from "@/constants/FontTheme";
import { IconTheme, MaterialIcons } from "@/constants/IconTheme";
import { useUser } from "@/context/UserContext";
import { useColors } from "@/hooks/useColors";
import { changePassword, fieldErrors, isNotDeployed } from "@/lib/accountApi";
import { useT, type TextKey } from "@/lib/i18n";
import { failureText, listBlocked, unblock, type BlockedPerson } from "@/lib/reportBlockApi";
import {
  canReplyToTicket,
  getTicket,
  isFromSupport,
  listMyTickets,
  replyToTicket,
  type TicketDetail,
  type TicketSummary,
} from "@/lib/ticketApi";

const STATUS_TEXT: Record<string, TextKey> = {
  open: "messages.statusOpen",
  in_progress: "messages.statusInProgress",
  resolved: "messages.statusResolved",
  closed: "messages.statusClosed",
};

function Screen({ title, children }: { title: string; children: ReactNode }) {
  const router = useRouter();
  const colors = useColors();
  const t = useT();
  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.background }]} edges={["top", "left", "right", "bottom"]}>
      <View style={styles.header}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/tabs/RiderProfile" as never))}
          hitSlop={12}
          style={styles.back}
          accessibilityRole="button"
          accessibilityLabel={t("common.goBack")}
        >
          <MaterialIcons name={IconTheme.back} size={22} color={colors.text} />
        </Pressable>
        <Text style={[fontTheme.titleMedium, styles.flex, { color: colors.text }]} numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
      </View>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        {children}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const FIELDS = [
  { key: "current_password", label: "account.currentPassword" },
  { key: "password", label: "account.newPassword" },
  { key: "password_confirmation", label: "account.confirmNewPassword" },
] as const satisfies readonly { key: string; label: TextKey }[];

export function ChangePasswordScreen() {
  const router = useRouter();
  const colors = useColors();
  const t = useT();
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const { current_password = "", password = "", password_confirmation = "" } = values;
    if (!current_password || !password) return setErrors({ current_password: t("account.passwordFillAll") });
    if (password !== password_confirmation) return setErrors({ password_confirmation: t("account.passwordMismatch") });
    setSaving(true);
    setErrors({});
    try {
      await changePassword(current_password, password, password_confirmation);
      setValues({}); // never keep passwords after the call
      Alert.alert(t("account.passwordChangedTitle"), t("account.passwordChangedBody"), [
        { text: t("common.ok"), onPress: () => router.back() },
      ]);
    } catch (error) {
      if (isNotDeployed(error)) return Alert.alert(t("common.comingSoon"), t("account.passwordUnavailable"));
      const fields = fieldErrors(error);
      if (Object.keys(fields).length) setErrors(fields);
      else Alert.alert(t("common.error"), t("account.passwordChangeFailed"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen title={t("account.changePassword")}>
      <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
        {FIELDS.map((field) => (
          <View key={field.key} style={styles.field}>
            <Text style={[fontTheme.labelSmall, { color: colors.text }]}>{t(field.label)}</Text>
            <TextInput
              style={[fontTheme.input, styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
              value={values[field.key] ?? ""}
              onChangeText={(text) => setValues((v) => ({ ...v, [field.key]: text }))}
              secureTextEntry
              autoCapitalize="none"
              accessibilityLabel={t(field.label)}
            />
            {errors[field.key] ? (
              <Text style={[fontTheme.bodySmall, { color: colors.error }]} accessibilityLiveRegion="polite">
                {errors[field.key]}
              </Text>
            ) : null}
          </View>
        ))}
        <Text style={[fontTheme.bodySmall, { color: colors.textMuted }]}>{t("account.passwordRule")}</Text>
        <Pressable
          style={[styles.primary, { backgroundColor: colors.success, opacity: saving ? 0.6 : 1 }]}
          onPress={() => void submit()}
          disabled={saving}
          accessibilityRole="button"
          accessibilityState={{ disabled: saving, busy: saving }}
        >
          <Text style={[fontTheme.button, { color: colors.white }]}>
            {saving ? t("account.passwordSaving") : t("account.updatePassword")}
          </Text>
        </Pressable>
      </ScrollView>
    </Screen>
  );
}

export function MyReportsScreen() {
  const router = useRouter();
  const colors = useColors();
  const t = useT();
  const [tickets, setTickets] = useState<TicketSummary[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      setTickets(await listMyTickets());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  return (
    <Screen title={t("messages.myReports")}>
      <FlatList
        data={tickets ?? []}
        keyExtractor={(ticket) => String(ticket.id)}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          failed ? (
            <Pressable onPress={() => void load()} accessibilityRole="button">
              <Text style={[fontTheme.bodySmall, { color: colors.error }]}>{t("messages.loadFailed")}</Text>
            </Pressable>
          ) : tickets ? (
            <Text style={[fontTheme.bodySmall, { color: colors.textMuted }]}>{t("messages.noReports")}</Text>
          ) : (
            <ActivityIndicator color={colors.success} />
          )
        }
        renderItem={({ item }) => (
          <Pressable
            style={[styles.card, { backgroundColor: colors.card }]}
            onPress={() => router.push(`/account/reports/${item.id}` as never)}
            accessibilityRole="button"
            accessibilityLabel={item.subject}
          >
            <View style={styles.flexGap}>
              <Text style={[fontTheme.titleSmall, { color: colors.text }]} numberOfLines={2}>
                {item.subject}
              </Text>
              {item.latest_message?.body ? (
                <Text style={[fontTheme.bodySmall, { color: colors.textMuted }]} numberOfLines={2}>
                  {item.latest_message.body}
                </Text>
              ) : null}
              <Text style={[fontTheme.labelSmall, { color: colors.success }]}>{t(STATUS_TEXT[item.status] ?? "messages.statusOpen")}</Text>
            </View>
            <MaterialIcons name={IconTheme.chevronRight} size={18} color={colors.textMuted} />
          </Pressable>
        )}
      />
    </Screen>
  );
}

export function BlockedPeopleScreen() {
  const colors = useColors();
  const t = useT();
  const [people, setPeople] = useState<BlockedPerson[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      setPeople(await listBlocked());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const remove = async (person: BlockedPerson) => {
    setBusyId(person.id);
    try {
      await unblock(person.id);
      setPeople((list) => list?.filter((p) => p.id !== person.id) ?? null);
      showSaganaToast({ type: "success", text1: t("safety.unblockedToast") });
    } catch (e) {
      showSaganaToast({ type: "error", text1: t(failureText(e, "safety.unblockFailed")) });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Screen title={t("safety.blockedPeople")}>
      <FlatList
        data={people ?? []}
        keyExtractor={(person) => String(person.id)}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          failed ? (
            <Pressable onPress={() => void load()} accessibilityRole="button">
              <Text style={[fontTheme.bodySmall, { color: colors.error }]}>{t("safety.blockedLoadFailed")}</Text>
            </Pressable>
          ) : people ? (
            <Text style={[fontTheme.bodySmall, { color: colors.textMuted }]}>{t("safety.blockedEmpty")}</Text>
          ) : (
            <ActivityIndicator color={colors.success} />
          )
        }
        renderItem={({ item }) => (
          <View style={[styles.card, { backgroundColor: colors.card }]}>
            <Text style={[fontTheme.titleSmall, styles.flex, { color: colors.text }]} numberOfLines={2}>
              {item.name}
            </Text>
            <Pressable
              onPress={() => void remove(item)}
              disabled={busyId !== null}
              hitSlop={14}
              accessibilityRole="button"
              accessibilityLabel={t("safety.unblockName", { name: item.name })}
              accessibilityState={{ disabled: busyId !== null, busy: busyId === item.id }}
            >
              <Text style={[fontTheme.button, { color: colors.success }]}>{t("safety.unblockShort")}</Text>
            </Pressable>
          </View>
        )}
      />
    </Screen>
  );
}

export function TicketThreadScreen() {
  const colors = useColors();
  const t = useT();
  const { user } = useUser();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [ticket, setTicket] = useState<TicketDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    if (!id) return setFailed(true);
    try {
      setTicket(await getTicket(id));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [id]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const send = async () => {
    if (!ticket || !draft.trim() || sending) return;
    setSending(true);
    try {
      const message = await replyToTicket(ticket.id, draft);
      setTicket({ ...ticket, messages: [...ticket.messages, message] });
      setDraft("");
    } catch {
      Alert.alert(t("common.error"), t("messages.replyFailed"));
      void load(); // the report may have been closed meanwhile
    } finally {
      setSending(false);
    }
  };

  if (!ticket) {
    return (
      <Screen title={t("messages.myReports")}>
        {failed ? (
          <Pressable style={styles.center} onPress={() => void load()} accessibilityRole="button">
            <Text style={[fontTheme.body, { color: colors.error }]}>{t("messages.loadFailed")}</Text>
          </Pressable>
        ) : (
          <ActivityIndicator style={styles.center} color={colors.success} />
        )}
      </Screen>
    );
  }

  return (
    <Screen title={ticket.subject}>
      <FlatList
        data={ticket.messages}
        keyExtractor={(message) => String(message.id)}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <Text style={[fontTheme.labelSmall, { color: colors.success }]}>{t(STATUS_TEXT[ticket.status] ?? "messages.statusOpen")}</Text>
        }
        renderItem={({ item }) => {
          const support = isFromSupport(item, user?.id);
          return (
            <View
              style={[
                styles.bubble,
                support
                  ? { alignSelf: "flex-start", backgroundColor: colors.card }
                  : { alignSelf: "flex-end", backgroundColor: colors.successContainer },
              ]}
            >
              <Text style={[fontTheme.labelSmall, { color: colors.textMuted }]}>
                {support ? t("messages.fromSupport") : t("messages.fromYou")}
              </Text>
              <Text style={[fontTheme.body, { color: colors.text }]}>{item.body}</Text>
            </View>
          );
        }}
      />
      {canReplyToTicket(ticket.status) ? (
        <View style={[styles.composer, { backgroundColor: colors.card }]}>
          <TextInput
            style={[fontTheme.input, styles.flex, styles.composerInput, { color: colors.text }]}
            value={draft}
            onChangeText={setDraft}
            placeholder={t("messages.replyPlaceholder")}
            placeholderTextColor={colors.textMuted}
            multiline
            maxLength={5000}
            accessibilityLabel={t("messages.replyPlaceholder")}
          />
          <Pressable
            onPress={() => void send()}
            disabled={!draft.trim() || sending}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t("messages.send")}
            accessibilityState={{ disabled: !draft.trim() || sending, busy: sending }}
          >
            {sending ? (
              <ActivityIndicator color={colors.success} />
            ) : (
              <MaterialIcons name={IconTheme.send} size={24} color={draft.trim() ? colors.success : colors.textMuted} />
            )}
          </Pressable>
        </View>
      ) : (
        <Text style={[fontTheme.bodySmall, styles.closed, { color: colors.textMuted }]}>{t("messages.reportClosed")}</Text>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  flexGap: { flex: 1, gap: 4 },
  header: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
  back: { padding: 6 },
  form: { padding: 16, gap: 16 },
  field: { gap: 6 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, minHeight: 48 },
  primary: { minHeight: 48, borderRadius: 12, alignItems: "center", justifyContent: "center", marginTop: 8 },
  list: { padding: 16, gap: 10 },
  card: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 12 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  bubble: { maxWidth: "85%", padding: 12, borderRadius: 12, gap: 4 },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: 10, padding: 10 },
  composerInput: { minHeight: 40, maxHeight: 140 },
  closed: { padding: 16, textAlign: "center" },
});
