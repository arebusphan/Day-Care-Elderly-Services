import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useFocusEffect } from "expo-router";
import React, { useCallback, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Text } from "./AppText";
import { useAuth } from "@/lib/auth";
import { accountApi, staffMoreApi } from "@/lib/services2";
import { Avatar, Badge, Card, colors, s } from "./ui";
import { GreenHeader } from "./GreenHeader";

type Item = { label: string; icon: React.ComponentProps<typeof Ionicons>["name"]; href: string; value?: string };

/** Tab "Tôi" (giống bản Figma): thẻ hồ sơ, menu có icon trong ô xám, thẻ đăng xuất */
export function MeScreen({ extra }: { extra: Item[] }) {
  const { user, logout } = useAuth();
  const [unread, setUnread] = useState(0);
  const [group, setGroup] = useState("");
  const isStaff = !!user?.roles.includes("Staff");
  useFocusEffect(useCallback(() => {
    accountApi.notifications(true, 1).then((r) => setUnread(r.unreadCount)).catch(() => setUnread(0));
    if (isStaff) staffMoreApi.overview().then((o) => setGroup(o.group?.groupName ?? "")).catch(() => setGroup(""));
  }, [isStaff]));

  const items: Item[] = [
    { label: "Thông báo", icon: "notifications-outline", href: "/notifications", value: unread ? `${unread} mới` : undefined },
    ...extra,
    { label: "Đổi mật khẩu", icon: "lock-closed-outline", href: "/password" },
  ];

  return (
    <>
    {isStaff && <GreenHeader title={user?.fullName ?? ""} sub={[group, user?.email].filter(Boolean).join(" · ")} right={<Avatar name={user?.fullName ?? "?"} size={46} />} />}
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      {!isStaff && <Card style={{ padding: 18, flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Avatar name={user?.fullName ?? "?"} size={60} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 17, fontWeight: "700", color: colors.text }}>{user?.fullName}</Text>
          <Text style={[s.muted, { marginTop: 4 }]}>{user?.email}</Text>
          <View style={{ marginTop: 8 }}><Badge text={isStaff ? `Nhân viên chăm sóc${group ? ` · ${group}` : ""}` : "Gia đình"} tone={isStaff ? "blue" : "teal"} /></View>
        </View>
      </Card>}
      <Card style={{ paddingVertical: 4 }}>
        {items.map((it, i) => (
          <Pressable key={it.href} onPress={() => router.push(it.href as never)} style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: i === items.length - 1 ? 0 : 1, borderColor: "#f1f5f9", opacity: pressed ? 0.7 : 1 }]}>
            <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: "#f1f5f9", alignItems: "center", justifyContent: "center" }}>
              <Ionicons name={it.icon} size={19} color={colors.primaryDark} />
            </View>
            <Text style={{ flex: 1, fontSize: 14.5, fontWeight: "600", color: colors.text }}>{it.label}</Text>
            {!!it.value && <Text style={s.muted}>{it.value}</Text>}
            <Ionicons name="chevron-forward" size={18} color={colors.faint} />
          </Pressable>
        ))}
      </Card>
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
