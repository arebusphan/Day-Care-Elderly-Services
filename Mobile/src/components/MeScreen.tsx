import { useLiveRefresh } from "@/lib/useLiveRefresh";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useFocusEffect } from "expo-router";
import React, { useCallback, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Text } from "./AppText";
import { useAuth } from "@/lib/auth";
import { accountApi, staffMoreApi } from "@/lib/services2";
import { Avatar, Card, colors, IconTile, s, type Tone } from "./ui";
import { GreenHeader } from "./GreenHeader";

type Item = { label: string; icon: React.ComponentProps<typeof Ionicons>["name"]; href: string; value?: string; tone?: Tone };

/** Tab "Tôi" (giống bản Figma): thẻ hồ sơ, menu có icon trong ô xám, thẻ đăng xuất */
export function MeScreen({ extra }: { extra: Item[] }) {
  const { user, logout } = useAuth();
  const [unread, setUnread] = useState(0);
  const [group, setGroup] = useState("");
  const isStaff = !!user?.roles.includes("Staff");
  const loadUnread = useCallback(() => {
    accountApi.notifications(true, 1).then((r) => setUnread(r.unreadCount)).catch(() => setUnread(0));
  }, []);
  useLiveRefresh(["notification"], loadUnread);
  useFocusEffect(useCallback(() => {
    loadUnread();
    if (isStaff) staffMoreApi.overview().then((o) => setGroup(o.group?.groupName ?? "")).catch(() => setGroup(""));
  }, [isStaff, loadUnread]));

  const notice: Item = { label: "Thông báo", icon: "notifications-outline", href: "/notifications", value: unread ? `${unread} mới` : undefined, tone: "orange" };
  const password: Item = { label: "Đổi mật khẩu", icon: "lock-closed-outline", href: "/password", tone: "violet" };
  // Gia đình: người thân + thông báo tách thành nhóm riêng
  const groups: Item[][] = isStaff ? [[notice, ...extra, password]] : [[...extra.slice(0, 1), notice], [...extra.slice(1), password]];

  return (
    <>
    <GreenHeader title={user?.fullName ?? ""} sub={(isStaff ? [group, user?.email] : ["Gia đình", user?.email]).filter(Boolean).join(" · ")} right={<Avatar name={user?.fullName ?? "?"} size={46} />} />
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      {groups.map((items, g) => (
      <Card key={g} style={{ paddingVertical: 4 }}>
        {items.map((it, i) => (
          <Pressable key={it.href} onPress={() => router.push(it.href as never)} style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: i === items.length - 1 ? 0 : 1, borderColor: "#f1f5f9", opacity: pressed ? 0.7 : 1 }]}>
            <IconTile icon={it.icon} tone={it.tone ?? "teal"} size={38} iconSize={19} />
            <Text style={{ flex: 1, fontSize: 14.5, fontWeight: "600", color: colors.text }}>{it.label}</Text>
            {!!it.value && <Text style={s.muted}>{it.value}</Text>}
            <Ionicons name="chevron-forward" size={18} color={colors.faint} />
          </Pressable>
        ))}
      </Card>
      ))}
      <Pressable onPress={() => void logout().then(() => router.replace("/login"))}>
        <Card style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Ionicons name="log-out-outline" size={20} color={colors.danger} />
          <Text style={{ fontWeight: "700", color: colors.danger, fontSize: 14.5 }}>Đăng xuất</Text>
        </Card>
      </Pressable>
      <Text style={[s.muted, { textAlign: "center" }]}>An Tâm Care · phiên bản 1.0.0</Text>
    </ScrollView>
    </>
  );
}
