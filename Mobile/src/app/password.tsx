import { goBack } from "@/lib/nav";
import { router } from "expo-router";
import { useState } from "react";
import Ionicons from "@expo/vector-icons/Ionicons";
import { ScrollView, View } from "react-native";
import { Text } from "@/components/AppText";
import { Button, Card, colors, Field, Notice, s } from "@/components/ui";
import { accountApi } from "@/lib/services2";
import { Stack } from "expo-router";
import { FamilyTopBar } from "@/components/FamilyTopBar";
import { useAuth } from "@/lib/auth";

export default function ChangePassword() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const { renewAfterPasswordChange, user } = useAuth();
  const isStaff = !!user?.roles.includes("Staff");

  const submit = async () => {
    setError("");
    if (!current || !next) { setError("Nhập đủ mật khẩu hiện tại và mật khẩu mới."); return; }
    if (next.length < 8 || !/[A-Za-z]/.test(next) || !/\d/.test(next)) { setError("Mật khẩu mới tối thiểu 8 ký tự, có cả chữ và số."); return; }
    if (next !== confirm) { setError("Nhập lại mật khẩu mới chưa khớp."); return; }
    setSaving(true);
    try {
      await accountApi.changePassword({ currentPassword: current, newPassword: next, confirmNewPassword: confirm });
      await renewAfterPasswordChange(next);
      setDone(true); setCurrent(""); setNext(""); setConfirm(""); }
    catch (err) { setError(err instanceof Error ? err.message : "Không đổi được mật khẩu."); }
    finally { setSaving(false); }
  };

  const score = [next.length >= 8, /[A-Za-z]/.test(next) && /[0-9]/.test(next), /[^A-Za-z0-9]/.test(next), next.length >= 12].filter(Boolean).length;
  const strength = score >= 3 ? ["Mạnh", "#10b981", "#047857"] : score === 2 ? ["Trung bình", "#f59e0b", "#b45309"] : ["Yếu", "#f43f5e", "#e11d48"];

  return (
    <View style={{ flex: 1 }}>
    {!isStaff && <><Stack.Screen options={{ headerShown: false }} /><FamilyTopBar back title="Đổi mật khẩu" /></>}
    <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
      <Card style={{ padding: 18 }}>
        <View style={[s.row, { gap: 12, marginBottom: 12 }]}>
          <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" }}>
            <Ionicons name="lock-closed-outline" size={22} color={colors.primaryDark} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: "700", color: colors.text, fontSize: 15 }}>Bảo vệ tài khoản</Text>
            <Text style={s.muted}>Mật khẩu ≥ 8 ký tự, có chữ và số</Text>
          </View>
        </View>
        <Field label="Mật khẩu hiện tại" value={current} onChangeText={setCurrent} secureTextEntry />
        <Field label="Mật khẩu mới" value={next} onChangeText={setNext} secureTextEntry />
        {!!next && (
          <View style={[s.row, { gap: 6, marginTop: -4, marginBottom: 12 }]}>
            <View style={{ flex: 1, height: 8, borderRadius: 99, backgroundColor: "#e2e8f0", overflow: "hidden" }}>
              <View style={{ width: `${Math.max(20, score * 25)}%`, height: 8, borderRadius: 99, backgroundColor: strength[1] }} />
            </View>
            <Text style={{ fontSize: 12.5, fontWeight: "700", color: strength[2] }}>{strength[0]}</Text>
          </View>
        )}
        <Field label="Nhập lại mật khẩu mới" value={confirm} onChangeText={setConfirm} secureTextEntry />
        {!!error && <Notice text={error} tone="error" />}
        {done && <Notice text="Đã đổi mật khẩu. Lần đăng nhập sau dùng mật khẩu mới." />}
      </Card>
      <View style={[s.row, { gap: 10 }]}>
        <Button title="Quay lại" variant="outline" onPress={() => goBack("/")} style={{ flex: 1 }} />
        <Button title="Đổi mật khẩu" onPress={() => void submit()} loading={saving} style={{ flex: 1 }} />
      </View>
    </ScrollView>
    </View>
  );
}
