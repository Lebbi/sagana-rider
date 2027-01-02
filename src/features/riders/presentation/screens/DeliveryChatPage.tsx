/**
 * src/features/riders/presentation/screens/DeliveryChatPage.tsx
 *
 * Rider chat with the farmer or the buyer of the delivery (RID-41), opened
 * from the message button on Active Delivery. Polls every 4 s while focused
 * and in the foreground. Read-only once the delivery has ended.
 */

import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import ReportBlockSheet from "@/components/chat/ReportBlockSheet";
import { showSaganaToast } from "@/components/ui/saganaToastConfig";
import { IconTheme, MaterialIcons } from "@/constants/IconTheme";
import { useUser } from "@/context/UserContext";
import { styles } from "@/features/riders/presentation/styles/DeliveryChatPage.styles";
import { usePollWhileActive } from "@/hooks/usePollWhileActive";
import { latestMessageId, mergeMessages, type ChatMessage } from "@/lib/chatMessages";
import { useAndroidKeyboardLift } from "@/hooks/useAndroidKeyboardLift";
import { useT } from "@/lib/i18n";
import {
  conflictMessage,
  isChatClosed,
  isDeliveryChatWith,
  listMessages,
  openDeliveryChat,
  sendMessage,
  type ChatMeta,
  type DeliveryChat,
  type DeliveryChatWith,
} from "@/lib/riderChatApi";

/** An open chat polls every 2 s (owner, APP-115: free option, no Reverb); usePollWhileActive stops it in the background. */
export const CHAT_POLL_INTERVAL_MS = 2000;

type Load =
  | { kind: "loading" }
  | { kind: "failed" }
  | { kind: "blocked"; message: string }
  | { kind: "ready"; chat: DeliveryChat };

const formatTime = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
};

export default function DeliveryChatPage() {
  const params = useLocalSearchParams<{ orderId?: string; with?: string }>();
  const orderId = Number(params.orderId) || 0;
  const withWhom = isDeliveryChatWith(params.with) ? params.with : null;
  // Tab screens stay mounted, so a new order or person remounts the chat with fresh state.
  return <Chat key={`${orderId}:${withWhom}`} orderId={orderId} withWhom={withWhom} />;
}

function Chat({ orderId, withWhom }: { orderId: number; withWhom: DeliveryChatWith | null }) {
  const router = useRouter();
  const t = useT();
  const insets = useSafeAreaInsets();
  const rootRef = useRef<View>(null);
  // The root runs to the screen bottom and pads the nav bar itself, so the input needs the rest.
  const keyboardLift = Math.max(0, useAndroidKeyboardLift(rootRef) - insets.bottom);
  const { user } = useUser();
  const valid = orderId > 0 && withWhom !== null;

  const [load, setLoad] = useState<Load>(valid ? { kind: "loading" } : { kind: "failed" });
  const [attempt, setAttempt] = useState(0);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [meta, setMeta] = useState<ChatMeta>({ readOnly: false, unavailable: false, blockId: null });
  const [menuVisible, setMenuVisible] = useState(false);
  const [draft, setDraft] = useState("");
  const messagesRef = useRef(messages);
  const sendingRef = useRef(false);
  const listRef = useRef<FlatList<ChatMessage>>(null);

  const chat = load.kind === "ready" ? load.chat : null;

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const closeChat = useCallback(() => {
    setMessages([]);
    setLoad({ kind: "blocked", message: t("chat.closed") });
  }, [t]);

  useEffect(() => {
    if (!withWhom || orderId <= 0) return;
    let cancelled = false;
    (async () => {
      try {
        const opened = await openDeliveryChat(orderId, withWhom);
        const { messages: list, meta: fresh } = await listMessages(opened.id);
        if (cancelled) return;
        setMessages(mergeMessages([], list));
        setMeta({ ...fresh, readOnly: opened.readOnly || fresh.readOnly });
        setLoad({ kind: "ready", chat: opened });
      } catch (e) {
        if (cancelled) return;
        if (isChatClosed(e)) return closeChat();
        const conflict = conflictMessage(e);
        setLoad(
          conflict === null
            ? { kind: "failed" }
            : { kind: "blocked", message: conflict || t("chat.notOpen") },
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [orderId, withWhom, attempt, t, closeChat]);

  const poll = useCallback(async () => {
    if (!chat) return;
    try {
      const { messages: fresh, meta: freshMeta } = await listMessages(
        chat.id,
        latestMessageId(messagesRef.current),
      );
      setMessages((prev) => mergeMessages(prev, fresh));
      setMeta(freshMeta);
    } catch (e) {
      if (!isChatClosed(e)) throw e; // the poller backs off
      closeChat();
    }
  }, [chat, closeChat]);

  usePollWhileActive(poll, {
    // A blocked chat can open again, an ended one cannot.
    enabled: chat !== null && (!meta.readOnly || meta.unavailable),
    intervalMs: CHAT_POLL_INTERVAL_MS,
    shouldSkip: () => sendingRef.current,
  });

  const send = async () => {
    const body = draft.trim();
    if (!chat || !body || sendingRef.current) return;
    const tempId = -Date.now();
    sendingRef.current = true;
    setDraft("");
    setMessages((prev) =>
      mergeMessages(prev, [
        { id: tempId, senderId: user?.id ?? 0, body, createdAt: new Date().toISOString(), pending: true },
      ]),
    );
    try {
      const sent = await sendMessage(chat.id, body);
      setMessages((prev) => mergeMessages(prev.filter((m) => m.id !== tempId), [sent]));
    } catch (e) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      if (isChatClosed(e)) {
        closeChat();
      } else if (conflictMessage(e) !== null) {
        // The delivery ended or someone blocked; the neutral note fits both until the next poll says which.
        setMeta((m) => ({ ...m, readOnly: true, unavailable: true }));
      } else {
        setDraft(body);
        showSaganaToast({ type: "error", text1: t("chat.sendFailed") });
      }
    } finally {
      sendingRef.current = false;
    }
  };

  const roleLabel = t(withWhom === "farmer" ? "chat.farmer" : "chat.buyer");
  const name = chat?.otherUser.name || roleLabel;
  const subtitle = chat?.orderCode ? `${roleLabel} · ${chat.orderCode}` : roleLabel;

  const goBack = () =>
    router.navigate({
      pathname: "/tabs/ActiveDeliveryPage",
      params: { orderId: String(orderId) },
    } as never);

  const renderMessage = ({ item }: { item: ChatMessage }) => {
    const mine = item.pending || item.senderId === user?.id;
    return (
      <View
        style={[
          styles.bubble,
          mine ? styles.bubbleMine : styles.bubbleTheirs,
          item.pending && styles.bubblePending,
        ]}
      >
        <Text style={mine ? styles.bodyMine : styles.bodyTheirs}>{item.body}</Text>
        <Text style={mine ? styles.timeMine : styles.timeTheirs}>{formatTime(item.createdAt)}</Text>
      </View>
    );
  };

  const canSend = draft.trim().length > 0;

  return (
    <View style={styles.screen}>
      <SafeAreaView ref={rootRef} style={styles.flex} edges={["top", "left", "right", "bottom"]}>
        {/* Android: lifted by useAndroidKeyboardLift instead (APP-115 c). */}
        <KeyboardAvoidingView
          style={[styles.flex, { paddingBottom: keyboardLift }]}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View style={styles.header}>
            <Pressable
              style={styles.backButton}
              onPress={goBack}
              accessibilityRole="button"
              accessibilityLabel={t("common.back")}
            >
              <MaterialIcons name={IconTheme.back} size={22} color="#087434" />
            </Pressable>
            <View style={styles.flex}>
              <Text style={styles.headerName} numberOfLines={1}>{name}</Text>
              <Text style={styles.headerSub} numberOfLines={1}>{subtitle}</Text>
            </View>
            {chat && (
              <Pressable
                style={styles.backButton}
                onPress={() => setMenuVisible(true)}
                accessibilityRole="button"
                accessibilityLabel={t("safety.menuTitle")}
              >
                <MaterialIcons name={IconTheme.moreVertical} size={22} color="#087434" />
              </Pressable>
            )}
          </View>

          {load.kind === "loading" && (
            <View style={styles.center}>
              <ActivityIndicator color="#087434" />
            </View>
          )}

          {load.kind === "failed" && (
            <View style={styles.center}>
              <MaterialIcons name={IconTheme.message} size={48} color="#C4C4C4" />
              <Text style={styles.centerText}>{t("chat.loadFailed")}</Text>
              {valid && (
                <Pressable
                  style={styles.retryButton}
                  onPress={() => {
                    setLoad({ kind: "loading" });
                    setAttempt((n) => n + 1);
                  }}
                  accessibilityRole="button"
                >
                  <Text style={styles.retryText}>{t("common.retry")}</Text>
                </Pressable>
              )}
            </View>
          )}

          {load.kind === "blocked" && (
            <View style={styles.center}>
              <MaterialIcons name={IconTheme.message} size={48} color="#C4C4C4" />
              <Text style={styles.centerText}>{load.message}</Text>
            </View>
          )}

          {chat && (
            <>
              <FlatList
                ref={listRef}
                style={styles.flex}
                data={messages}
                keyExtractor={(m) => String(m.id)}
                renderItem={renderMessage}
                contentContainerStyle={styles.list}
                onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
                ListEmptyComponent={
                  <View style={styles.center}>
                    <Text style={styles.centerText}>{t("chat.empty")}</Text>
                  </View>
                }
              />
              {meta.blockId && (meta.unavailable || !meta.readOnly) ? (
                <Text style={styles.readOnlyNote}>
                  {t(meta.readOnly ? "safety.youBlocked" : "safety.youBlockedOpen")}{" "}
                  <Text style={styles.unblockLink} onPress={() => setMenuVisible(true)} accessibilityRole="button">
                    {t("safety.unblockShort")}
                  </Text>
                </Text>
              ) : meta.readOnly ? (
                <Text style={styles.readOnlyNote}>{t(meta.unavailable ? "safety.unavailable" : "chat.readOnly")}</Text>
              ) : null}
              {meta.readOnly ? null : (
                <View style={styles.inputRow}>
                  <TextInput
                    style={styles.input}
                    value={draft}
                    onChangeText={setDraft}
                    placeholder={t("chat.placeholder")}
                    placeholderTextColor="#7A7A7A"
                    multiline
                    accessibilityLabel={t("chat.placeholder")}
                  />
                  <Pressable
                    style={[styles.sendButton, !canSend && styles.sendButtonDisabled]}
                    onPress={send}
                    disabled={!canSend}
                    accessibilityRole="button"
                    accessibilityLabel={t("chat.send")}
                    accessibilityState={{ disabled: !canSend }}
                  >
                    <MaterialIcons name={IconTheme.send} size={20} color="#FFFFFF" />
                  </Pressable>
                </View>
              )}
              <ReportBlockSheet
                visible={menuVisible}
                onClose={() => setMenuVisible(false)}
                conversationId={chat.id}
                blockId={meta.blockId}
                // The next poll says whether the chat itself closed or opened again.
                onBlockChange={(blockId) => setMeta((m) => ({ ...m, blockId }))}
              />
            </>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
