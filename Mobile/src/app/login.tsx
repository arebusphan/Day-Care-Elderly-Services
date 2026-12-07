import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { Text } from "@/components/AppText";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, Card, colors, Field, GRADIENT, Notice, s } from "@/components/ui";
import { LAST_EMAIL_KEY, useAuth } from "@/lib/auth";
import { storage } from "@/lib/storage";
import { API_URL } from "@/lib/config";

/** Đăng nhập (giống bản Figma): đầu trang gradient xanh ngọc + logo, thẻ trắng đè lên */
export default function Login() {
  const { login } = useAuth();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  // Ghi nhớ đăng nhập 30 ngày trên máy này (mặc định bật)
  const [remember, setRemember] = useState(true);

  useEffect(() => {
    void storage.get(LAST_EMAIL_KEY).then((saved) => { if (saved) setEmail((cur) => cur || saved); }).catch(() => undefined);
  }, []);

  const submit = async () => {
    if (!email.trim() || !password) { setError("Nhập email và mật khẩu."); return; }
    setLoading(true); setError("");
    try {
      await login(email, password, remember);
      router.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đăng nhập thất bại.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        <LinearGradient colors={GRADIENT} locations={[0, 0.55, 1]} start={{ x: 0.33, y: 0 }} end={{ x: 0.67, y: 1 }}
          style={{ height: 286 + insets.top, paddingTop: insets.top + 44, alignItems: "center", overflow: "hidden" }}>
          <View style={{ position: "absolute", right: -40, top: -30, width: 180, height: 180, borderRadius: 90, backgroundColor: "rgba(255,255,255,0.12)" }} />
          <View style={{ position: "absolute", left: -30, bottom: -60, width: 140, height: 140, borderRadius: 70, backgroundColor: "rgba(255,255,255,0.08)" }} />
          <View style={{ width: 76, height: 76, borderRadius: 24, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", marginBottom: 16 }}>
            <Ionicons name="heart-outline" size={40} color={colors.primary} />
          </View>
          <Text style={{ color: "#fff", fontSize: 28, fontWeight: "800" }}>An Tâm Care</Text>
          <Text style={{ color: "rgba(255,255,255,0.9)", fontSize: 14.5, marginTop: 6 }}>Dành cho nhân viên chăm sóc và gia đình</Text>
        </LinearGradient>

        <View style={{ paddingHorizontal: 18, marginTop: -36 }}>
          <Card style={{ padding: 20 }}>
            <Text style={{ fontSize: 20, fontWeight: "800", color: colors.text, marginBottom: 4 }}>Đăng nhập</Text>
            <Text style={[s.muted, { marginBottom: 12 }]}>Dùng tài khoản trung tâm đã cấp cho bạn</Text>
            {!!error && <Notice text={error} tone="error" />}
            <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="ten@email.com" />
            <Field label="Mật khẩu" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" placeholder="••••••••" onSubmitEditing={() => void submit()} />
            <View style={[s.row, { justifyContent: "space-between", marginTop: -2, marginBottom: 16 }]}>
              <Pressable onPress={() => setRemember((v) => !v)} hitSlop={8} accessibilityRole="checkbox" accessibilityState={{ checked: remember }}
                style={[s.row, { gap: 8 }]}>
                <Ionicons name={remember ? "checkbox" : "square-outline"} size={20} color={remember ? colors.primary : colors.faint} />
                <Text style={{ fontSize: 13, color: colors.text }}>Ghi nhớ đăng nhập</Text>
              </Pressable>
              <Pressable onPress={() => router.push({ pathname: "/forgot", params: { email } })} hitSlop={8}>
                <Text style={{ fontSize: 13, fontWeight: "600", color: colors.primaryDark }}>Quên mật khẩu?</Text>
              </Pressable>
            </View>
            <Button title="Đăng nhập" onPress={() => void submit()} loading={loading} style={{ paddingVertical: 14 }} />
          </Card>
          <Text style={[s.muted, { textAlign: "center", marginTop: 10 }]}>Chưa có tài khoản? Liên hệ trung tâm để được cấp.</Text>
          {__DEV__ && <Text style={[s.muted, { textAlign: "center", marginTop: 16, fontSize: 11, color: colors.faint }]}>Máy chủ: {API_URL}</Text>}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
