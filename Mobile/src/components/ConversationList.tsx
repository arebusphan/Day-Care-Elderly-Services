import { router, useFocusEffect } from "expo-router";
import React, { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { dmLabel } from "@/lib/api";
import { Text, TextInput } from "./AppText";
import Ionicons from "@expo/vector-icons/Ionicons";
import { onChatMessage } from "@/lib/chatHub";
import { messageApi } from "@/lib/services2";
import type { Conversation } from "@/lib/types2";
import { Avatar, Badge, Card, colors, Empty, ListRow, Loading, Notice, Section, s } from "./ui";

/**
 * Tab Tin nhắn: mỗi hội thoại gắn 1 cụ (gia đình ↔ nhân viên phụ trách).
 * startOptions: các cụ có thể bắt đầu hội thoại (gia đình: người thân; staff: cụ trong nhóm).
 */
export function ConversationList({ me, startOptions }: { me: "staff" | "family"; startOptions: () => Promise<{ elderlyId: number; fullName: string }[]> }) {
  const [items, setItems] = useState<Conversation[]>([]);
  const [options, setOptions] = useState<{ elderlyId: number; fullName: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const [list, opts] = await Promise.all([messageApi.conversations(), startOptions().catch(() => [])]);
      setItems(list);
      setOptions(opts.filter((o) => !list.some((c) => c.elderlyId === o.elderlyId)));
    } catch (err) { setError(err instanceof Error ? err.message : "Không tải được tin nhắn."); }
    finally { setLoading(false); }
  }, [startOptions]);
  // Đang mở tab: có tin mới (SignalR) thì cập nhật danh sách + số chưa đọc
  useFocusEffect(useCallback(() => { void load(); return onChatMessage(() => void load()); }, [load]));

  const open = (c: Conversation) => router.push({ pathname: "/chat/[id]", params: { id: String(c.conversationId), title: `${c.elderlyName} · ${me === "staff" ? c.familyName : c.staffName}` } });
  const start = async (elderlyId: number) => {
    setError("");
    try {
      // BE chỉ trả conversationId: tải lại danh sách để có tên gia đình / nhân viên rồi mở
      const { conversationId } = await messageApi.start(elderlyId);
      const list = await messageApi.conversations();
      setItems(list);
      setOptions((o) => o.filter((x) => x.elderlyId !== elderlyId));
      const c = list.find((x) => x.conversationId === conversationId);
      if (c) open(c);
      else router.push({ pathname: "/chat/[id]", params: { id: String(conversationId), title: options.find((o) => o.elderlyId === elderlyId)?.fullName ?? "Tin nhắn" } });
    }
    catch (err) { setError(err instanceof Error ? err.message : "Không mở được hội thoại."); }
  };
  const when = (v: string | null) => {
    if (!v) return "";
    const d = new Date(v);
    return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }) : dmLabel(d);
  };

  const match = (v: string | null | undefined) => (v ?? "").toLowerCase().includes(q.trim().toLowerCase());
  const shown = items.filter((c) => !q.trim() || match(c.elderlyName) || match(c.familyName) || match(c.staffName));
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 12 }} refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}>
      {!!error && <Notice text={error} tone="error" />}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#fff", borderRadius: 14, borderWidth: 1.5, borderColor: "#cbd5e1", paddingHorizontal: 13, minHeight: 44, marginBottom: 12 }}>
        <Ionicons name="search" size={18} color={colors.faint} />
        <TextInput value={q} onChangeText={setQ} placeholder="Tìm cuộc trò chuyện" placeholderTextColor="#94a3b8" style={{ flex: 1, paddingVertical: 10, fontSize: 14.5, color: colors.text }} />
      </View>
      {loading ? <Loading /> : (
        <>
          {shown.length > 0 && (
            <Card style={{ paddingVertical: 4, paddingHorizontal: 14 }}>
              {shown.map((c, i) => {
                const other = me === "staff" ? c.familyName : c.staffName;
                return (
                  <Pressable key={c.conversationId} onPress={() => open(c)} style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: i === shown.length - 1 ? 0 : 1, borderColor: "#f1f5f9", opacity: pressed ? 0.7 : 1 }]}>
                    <Avatar name={other} size={46} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={[s.row, { justifyContent: "space-between" }]}>
                        <Text style={{ fontWeight: "700", fontSize: 14.5, color: colors.text, flex: 1 }} numberOfLines={1}>{other}</Text>
                        <Text style={s.muted}>{when(c.lastMessageAt)}</Text>
                      </View>
                      <View style={[s.row, { justifyContent: "space-between", marginTop: 4 }]}>
                        <Text style={{ fontSize: 13.5, color: colors.muted, flex: 1 }} numberOfLines={1}>{c.lastMessage ?? "Chưa có tin nhắn"}</Text>
                        {c.unreadCount > 0 && <View style={{ backgroundColor: colors.primary, borderRadius: 99, paddingHorizontal: 7, paddingVertical: 1 }}><Text style={{ color: "#fff", fontSize: 12, fontWeight: "600" }}>{c.unreadCount}</Text></View>}
                      </View>
                      <View style={{ marginTop: 4 }}><Badge text={me === "staff" ? `Gia đình cụ ${c.elderlyName}` : `Nhân viên · Cụ ${c.elderlyName}`} tone="teal" /></View>
                    </View>
                  </Pressable>
                );
              })}
            </Card>
          )}
          {shown.length === 0 && options.length === 0 && <Empty text={q.trim() ? "Không tìm thấy hội thoại." : "Chưa có hội thoại."} />}
          {options.length > 0 && (
            <>
              <Section title="Nhắn tin mới" />
              <Card style={{ paddingVertical: 4 }}>
                {options.map((o, i) => (
                  <ListRow key={o.elderlyId} last={i === options.length - 1} onPress={() => void start(o.elderlyId)}
                    left={<Avatar name={o.fullName} active={false} />}
                    title={o.fullName} sub={me === "staff" ? "Nhắn gia đình" : "Nhắn nhân viên phụ trách"}
                    right={<Ionicons name="create-outline" size={20} color={colors.primary} />} />
                ))}
              </Card>
            </>
          )}
        </>
      )}
    </ScrollView>
  );
}
