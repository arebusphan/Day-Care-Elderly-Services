import { Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import Ionicons from "@expo/vector-icons/Ionicons";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, View } from "react-native";
import { Text, TextInput } from "@/components/AppText";
import { Badge, colors, Loading, Notice, s } from "@/components/ui";
import { messageApi } from "@/lib/services2";
import type { ChatMessage } from "@/lib/types2";

/** Màn chat 1 hội thoại; tự làm mới mỗi 10 giây */
export default function Chat() {
  const { id, title } = useLocalSearchParams<{ id: string; title?: string }>();
  const conversationId = Number(id);
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const listRef = useRef<FlatList<ChatMessage>>(null);

  const load = useCallback(async () => {
    try { setMessages(await messageApi.messages(conversationId)); setError(""); }
    catch (err) { setError(err instanceof Error ? err.message : "Không tải được tin nhắn."); }
  }, [conversationId]);
  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 10000);
    return () => clearInterval(timer);
  }, [load]);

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
          {(title ?? "").includes(" · ") && <Text style={{ fontSize: 12, fontWeight: "500", color: colors.muted }} numberOfLines={1}>Về cụ {(title ?? "").split(" · ")[0]}</Text>}
        </View>
      ) }} />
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
