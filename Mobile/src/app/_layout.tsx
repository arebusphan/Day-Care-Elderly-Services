import {
  BeVietnamPro_400Regular, BeVietnamPro_500Medium, BeVietnamPro_600SemiBold, BeVietnamPro_700Bold, BeVietnamPro_800ExtraBold, useFonts,
} from "@expo-google-fonts/be-vietnam-pro";
import { router, Stack, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { View } from "react-native";
import { AuthProvider, useAuth } from "@/lib/auth";
import { FONTS } from "@/components/AppText";
import { colors, Loading } from "@/components/ui";
import { greenStackHeader } from "@/components/GreenHeader";
import { FamilyBottomBar } from "@/components/FamilyBottomBar";
import { FamilyDrawer } from "@/components/FamilyDrawer";
import { FamilyTopBar } from "@/components/FamilyTopBar";
import { FamilyMenuProvider } from "@/lib/familyMenu";

/** Mất phiên (đăng xuất / hết hạn mà không làm mới được) khi đang ở màn con → về màn đăng nhập */
function AuthGuard() {
  const { user, ready } = useAuth();
  const segments = useSegments();
  const first = segments[0] as string | undefined;
  const publicScreen = !first || first === "login" || first === "forgot";
  useEffect(() => {
    if (ready && !user && !publicScreen) router.replace("/login");
  }, [ready, user, publicScreen]);
  return null;
}

/** Thanh đầu mới của Gia đình cho các màn con (←, tiêu đề, chuông, ☰) */
const fam = (title: string) => ({ headerShown: true, header: () => <FamilyTopBar back title={title} /> }) as const;

/** Màn có thanh đầu xanh nên chữ thanh trạng thái màu trắng ở các màn đó */
function AppStatusBar() {
  const { user } = useAuth();
  const first = useSegments()[0] as string | undefined;
  const green = user?.roles.includes("Staff")
    ? ["staff", "care", "elder", "staff-messages", "notifications"].includes(first ?? "")
    : !!user && ["family-elderly", "family-messages"].includes(first ?? "");
  return <StatusBar style={green ? "light" : "dark"} />;
}

/**
 * Stack gốc: 2 nhóm tab (staff, family) + các màn chi tiết mở đè lên tab (ẩn thanh tab khi vào chi tiết).
 * Nạp font Be Vietnam Pro trước khi vẽ (giống bản Figma).
 */
export default function RootLayout() {
  const [loaded, failed] = useFonts({ BeVietnamPro_400Regular, BeVietnamPro_500Medium, BeVietnamPro_600SemiBold, BeVietnamPro_700Bold, BeVietnamPro_800ExtraBold });
  if (!loaded && !failed) return <Loading />;
  return (
    <AuthProvider>
      <FamilyMenuProvider>
      <AppStatusBar />
      <AuthGuard />
      <View style={{ flex: 1 }}>
      <Stack
        screenOptions={{
          headerTintColor: colors.text,
          headerTitleStyle: { fontFamily: FONTS[700], fontSize: 17 },
          headerTitleAlign: "center",
          headerShadowVisible: false,
          headerStyle: { backgroundColor: "#fff" },
          headerBackTitle: "Quay lại",
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="forgot" options={{ title: "Quên mật khẩu" }} />
        <Stack.Screen name="staff" options={{ headerShown: false }} />
        <Stack.Screen name="family" options={{ headerShown: false }} />
        <Stack.Screen name="care/[id]" options={{ title: "Chăm sóc" }} />
        <Stack.Screen name="follow/[id]" options={fam("Theo dõi")} />
        <Stack.Screen name="chat/[id]" options={{ title: "Tin nhắn" }} />
        <Stack.Screen name="medication/[id]" options={{ title: "Kế hoạch thuốc" }} />
        <Stack.Screen name="schedule" options={{ title: "Lịch & đơn nghỉ" }} />
        <Stack.Screen name="notifications" options={{ title: "Thông báo" }} />
        <Stack.Screen name="elder/[id]" options={{ title: "Hồ sơ cụ", ...greenStackHeader }} />
        <Stack.Screen name="staff-messages" options={{ title: "Tin nhắn", ...greenStackHeader }} />
        <Stack.Screen name="family-elderly" options={fam("Người thân của tôi")} />
        <Stack.Screen name="family-messages" options={fam("Tin nhắn")} />
        <Stack.Screen name="password" options={{ title: "Đổi mật khẩu" }} />
        <Stack.Screen name="profile/[id]" options={fam("Hồ sơ người thân")} />
        <Stack.Screen name="manage/[id]" options={fam("Đón, vắng & điểm danh")} />
        <Stack.Screen name="register" options={fam("Đăng ký gói")} />
        <Stack.Screen name="addons" options={fam("Dịch vụ bổ sung")} />
        <Stack.Screen name="my-services" options={fam("Dịch vụ của tôi")} />
        <Stack.Screen name="invoices" options={fam("Hóa đơn & chi phí")} />
        <Stack.Screen name="feedback" options={fam("Đánh giá dịch vụ")} />
        <Stack.Screen name="supplies" options={{ title: "Vật tư y tế" }} />
      </Stack>
      <FamilyBottomBar />
      <FamilyDrawer />
      </View>
      </FamilyMenuProvider>
    </AuthProvider>
  );
}
