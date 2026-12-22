import Ionicons from "@expo/vector-icons/Ionicons";
import { Redirect, Tabs } from "expo-router";
import React from "react";
import { Platform, View } from "react-native";
import { roleOf, useAuth, type MobileRole } from "@/lib/auth";
import { FONTS } from "./AppText";
import { colors, Loading } from "./ui";

type IconName = React.ComponentProps<typeof Ionicons>["name"];
export type TabDef = { name: string; title: string; icon: IconName; headerTitle?: string; headerShown?: boolean };

/** Thanh tab dưới dùng chung cho Staff và Gia đình; sai vai trò thì về màn điều hướng. */
export function RoleTabs({ role, tabs, overlay, hideBar }: { role: MobileRole; tabs: TabDef[]; overlay?: React.ReactNode; hideBar?: boolean }) {
  const { user, ready } = useAuth();
  if (!ready) return <Loading />;
  if (!user) return <Redirect href="/login" />;
  if (roleOf(user) !== role) return <Redirect href="/" />;
  return (
    <View style={{ flex: 1 }}>
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.faint,
        headerTitleStyle: { fontFamily: FONTS[800], fontSize: 22, color: colors.text },
        headerTitleAlign: "left",
        headerShadowVisible: false,
        headerStyle: { backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: colors.line },
        tabBarStyle: hideBar ? { display: "none" } : { backgroundColor: "#fff", borderTopColor: colors.line, height: 66 + (Platform.OS === "ios" ? 12 : 0), paddingTop: 8 },
        tabBarLabelStyle: { fontSize: 11, fontFamily: FONTS[600], marginBottom: Platform.OS === "ios" ? 0 : 6 },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      {tabs.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            headerTitle: t.headerTitle ?? t.title,
            headerShown: t.headerShown ?? true,
            tabBarIcon: ({ color, focused }) => (
              <View style={{ alignItems: "center" }}>
                {/* vạch nhỏ phía trên tab đang chọn (giống bản Figma) */}
                <View style={{ position: "absolute", top: -8, width: 28, height: 3, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, backgroundColor: focused ? colors.primary : "transparent" }} />
                <Ionicons name={focused ? (String(t.icon).replace("-outline", "") as IconName) : t.icon} color={String(color)} size={23} />
              </View>
            ),
          }}
        />
      ))}
    </Tabs>
    {overlay}
    </View>
  );
}
