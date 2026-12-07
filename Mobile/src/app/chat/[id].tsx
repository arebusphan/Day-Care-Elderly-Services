import { Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import Ionicons from "@expo/vector-icons/Ionicons";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Linking, Platform, Pressable, View } from "react-native";
import { Text, TextInput } from "@/components/AppText";
import { Badge, colors, Loading, Notice, s } from "@/components/ui";
import { onChatMessage, onChatState } from "@/lib/chatHub";
import { messageApi } from "@/lib/services2";
import { callApi } from "@/lib/services3";
import type { ChatMessage } from "@/lib/types2";
import type { CallInfo } from "@/lib/types3";

/** Có SignalR thì tin mới đến ngay; hỏi lại định kỳ chỉ để dự phòng khi mất kết nối */
const POLL_MS = 60_000;

/** Màn chat 1 hội thoại: tin mới qua SignalR, nút gọi video Zalo / gọi điện cho bên kia */
export default function Chat() {
  const { id, title } = useLocalSearchParams<{ id: string; title?: string }>();
  const conversationId = Number(id);
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [live, setLive] = useState(false);
  const [callInfo, setCallInfo] = useState<CallInfo | null>(null);
  const listRef = useRef<FlatList<ChatMessage>>(null);

  const load = useCallback(async () => {
    try { setMessages(await messageApi.messages(conversationId)); setError(""); }
    catch (err) { setError(err instanceof Error ? err.message : "Không tải được tin nhắn."); }
  }, [conversationId]);
  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(timer);
  }, [load]);
  // Tin mới của cuộc này → thêm ngay rồi tải lại (để BE đánh dấu đã xem)
  useEffect(() => {
    const off = onChatMessage((e) => {
      if (e.conversationId !== conversationId) return;
      setMessages((m) => (m && !m.some((x) => x.messageId === e.message.messageId) ? [...m, { ...e.message, isMine: false }] : m));
      void load();
    });
    const offState = onChatState(setLive);
    return () => { off(); offState(); };
  }, [conversationId, load]);
  useEffect(() => {
    callApi.info(conversationId).then(setCallInfo).catch(() => setCallInfo(null));
  }, [conversationId]);

  const callZalo = async () => {
    if (!callInfo?.zaloUrl) { setError(callInfo ? `${callInfo.name} chưa có số điện thoại để gọi Zalo.` : "Chưa lấy được số để gọi."); return; }
    try { await Linking.openURL(callInfo.zaloUrl); }
    catch { setError("Không mở được Zalo trên máy này."); return; }
    // Báo trong khung chat để bên kia biết mở Zalo nghe máy (giống web)
    messageApi.send(conversationId, `📹 Đang gọi video qua Zalo cho ${callInfo.name} — vui lòng mở Zalo để nhận cuộc gọi.`)
      .then((m) => setMessages((cur) => (cur ? [...cur, m] : [m]))).catch(() => undefined);
  };
  const callPhone = () => {
    if (!callInfo?.phone) { setError(callInfo ? `${callInfo.name} chưa có số điện thoại.` : "Chưa lấy được số để gọi."); return; }
    Linking.openURL(`tel:${callInfo.phone}`).catch(() => setError("Máy này không gọi điện được."));
  };

  const send = async () => {
    const content = text.trim();
    if (!content) return;
    setSending(true);
    try { await messageApi.send(conversationId, content); setText(""); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : "Không gửi được."); }
    finally { setSending(false); }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={90}>
      <Stack.Screen options={{ headerTitle: () => (
        <View style={{ alignItems: "center" }}>
          <Text style={{ fontSize: 16, fontWeight: "700", color: colors.text }} numberOfLines={1}>{(title ?? "Tin nhắn").split(" · ").slice(-1)[0]}</Text>
          <View style={[s.row, { gap: 4 }]}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: live ? colors.ok : "#cbd5e1" }} />
            <Text style={{ fontSize: 12, fontWeight: "500", color: colors.muted }} numberOfLines={1}>
              {(title ?? "").includes(" · ") ? `Về cụ ${(title ?? "").split(" · ")[0]}` : live ? "Trực tuyến" : "Đang kết nối"}
            </Text>
          </View>
        </View>
      ), headerRight: () => (
        <View style={[s.row, { gap: 14, marginRight: 4 }]}>
          <Pressable onPress={callPhone} hitSlop={8} disabled={!callInfo} accessibilityLabel="Gọi điện"><Ionicons name="call-outline" size={21} color={callInfo?.phone ? colors.primary : colors.faint} /></Pressable>
          <Pressable onPress={() => void callZalo()} hitSlop={8} disabled={!callInfo} accessibilityLabel="Gọi video Zalo"><Ionicons name="videocam-outline" size={24} color={callInfo?.zaloUrl ? colors.primary : colors.faint} /></Pressable>
        </View>
      ) }} />
      {!!callInfo && <Text style={[s.muted, { textAlign: "center", fontSize: 12, paddingVertical: 6, backgroundColor: "#fff", borderBottomWidth: 1, borderColor: colors.line }]}>Gọi cho {callInfo.name} · {callInfo.role}{callInfo.phone ? ` · ${callInfo.phone}` : " · chưa có số"}</Text>}
      {!!error && <View style={{ padding: 12 }}><Notice text={error} tone="error" /></View>}
      {messages === null ? <Loading /> : (
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => String(m.messageId)}
          style={{ backgroundColor: "#f1f5f7" }} contentContainerStyle={{ padding: 16, gap: 8 }}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
          ListEmptyComponent={<Text style={[s.muted, { textAlign: "center", padding: 24 }]}>Chưa có tin nhắn. Hãy gửi tin đầu tiên.</Text>}
          renderItem={({ item, index }) => {
            const day = new Date(item.sentAt).toDateString();
            const prev = index > 0 ? new Date(messages[index - 1].sentAt).toDateString() : "";
            const label = day === new Date().toDateString() ? "Hôm nay" : new Date(item.sentAt).toLocaleDateString("vi-VN", { weekday: "short", day: "2-digit", month: "2-digit" });
            return (
              <View>
                {day !== prev && <View style={{ alignItems: "center", marginBottom: 12, marginTop: index ? 4 : 0 }}><Badge text={label} /></View>}
                <View style={{ alignSelf: item.isMine ? "flex-end" : "flex-start", maxWidth: "76%" }}>
                  <View style={{ backgroundColor: item.isMine ? colors.primary : "#fff", borderRadius: 16, borderBottomRightRadius: item.isMine ? 4 : 16, borderBottomLeftRadius: item.isMine ? 16 : 4, paddingHorizontal: 13, paddingVertical: 10, borderWidth: item.isMine ? 0 : 1, borderColor: colors.line }}>
                    <Text style={{ color: item.isMine ? "#fff" : colors.text, fontSize: 14, lineHeight: 20 }}>{item.content}</Text>
                  </View>
                  <Text style={[s.muted, { fontSize: 11, marginTop: 3, alignSelf: item.isMine ? "flex-end" : "flex-start" }]}>{new Date(item.sentAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}{item.isMine && item.readAt ? " · Đã xem" : ""}</Text>
                </View>
              </View>
            );
          }}
        />
      )}
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 14, borderTopWidth: 1, borderColor: colors.line, backgroundColor: "#fff" }}>
        <TextInput value={text} onChangeText={setText} placeholder="Nhập tin nhắn..." placeholderTextColor="#94a3b8" multiline style={{ flex: 1, minHeight: 42, maxHeight: 100, backgroundColor: "#fff", borderWidth: 1.5, borderColor: "#cbd5e1", borderRadius: 22, paddingHorizontal: 14, paddingVertical: 9, fontSize: 14.5, color: colors.text }} />
        <Pressable onPress={() => void send()} disabled={!text.trim() || sending} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: colors.primary, opacity: text.trim() ? 1 : 0.5, alignItems: "center", justifyContent: "center" }}>
          {sending ? <ActivityIndicator color="#fff" /> : <Ionicons name="send" size={19} color="#fff" />}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
