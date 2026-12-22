import Ionicons from "@expo/vector-icons/Ionicons";
import { router, usePathname } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, Pressable, View } from "react-native";
import { onChatMessage } from "@/lib/chatHub";
import { messageApi } from "@/lib/services2";
import { Text } from "./AppText";
import { colors } from "./ui";

/** Bong bóng chat nổi ở góc phải, thay cho tab Tin nhắn; số đỏ = tin chưa đọc */
export function ChatBubble({ href = "/staff-messages", bottom = 82 }: { href?: "/staff-messages" | "/family-messages"; bottom?: number }) {
  const path = usePathname();
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    const load = () => { messageApi.conversations().then((l) => setUnread(l.reduce((n, c) => n + c.unreadCount, 0))).catch(() => undefined); };
    load();
    return onChatMessage(load);
  }, [path]);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={unread ? `Tin nhắn, ${unread} chưa đọc` : "Tin nhắn"} onPress={() => router.push(href)}
      style={{ position: "absolute", right: 16, bottom: bottom + (Platform.OS === "ios" ? 12 : 0), width: 54, height: 54, borderRadius: 27, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", shadowColor: "#0f172a", shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 6 }}>
      <Ionicons name="chatbubble-ellipses" size={26} color="#fff" />
      {unread > 0 && (
        <View style={{ position: "absolute", top: -2, right: -2, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: colors.danger, borderWidth: 2, borderColor: "#fff", alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: "#fff", fontSize: 10.5, fontWeight: "700" }}>{unread > 99 ? "99+" : unread}</Text>
        </View>
      )}
    </Pressable>
  );
}
