import { goBack } from "@/lib/nav";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { Text } from "@/components/AppText";
import { Button, Card, colors, Field, Notice, s } from "@/components/ui";
import { api } from "@/lib/api";

/** Quên mật khẩu: nhập email → nhận mã 6 số qua email → đặt mật khẩu mới (API /api/auth/forgot-password, reset-password) */
export default function Forgot() {
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(params.email ?? "");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const send = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setError("Nhập đúng email tài khoản."); return; }
    setSaving(true); setError("");
    try { await api.post("/api/auth/forgot-password", { email: email.trim() }); setSent(true); }
    catch (err) { setError(err instanceof Error ? err.message : "Không gửi được mã."); }
    finally { setSaving(false); }
  };
  const reset = async () => {
    if (!/^\d{6}$/.test(code.trim())) { setError("Mã xác nhận gồm 6 chữ số."); return; }
    if (next.length < 8 || !/[A-Za-z]/.test(next) || !/\d/.test(next)) { setError("Mật khẩu mới tối thiểu 8 ký tự, có cả chữ và số."); return; }
    if (next !== confirm) { setError("Nhập lại mật khẩu mới chưa khớp."); return; }
    setSaving(true); setError("");
    try { await api.post("/api/auth/reset-password", { email: email.trim(), code: code.trim(), newPassword: next, confirmNewPassword: confirm }); setDone(true); }
    catch (err) { setError(err instanceof Error ? err.message : "Không đặt lại được mật khẩu."); }
    finally { setSaving(false); }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
      <Card style={{ padding: 18 }}>
        <View style={[s.row, { gap: 12, marginBottom: 12 }]}>
          <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" }}>
            <Ionicons name="key-outline" size={22} color={colors.primaryDark} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: "700", color: colors.text, fontSize: 15 }}>Đặt lại mật khẩu</Text>
            <Text style={s.muted}>{sent ? "Nhập mã 6 số đã gửi tới email của bạn" : "Trung tâm sẽ gửi mã xác nhận qua email"}</Text>
          </View>
        </View>
        {!!error && <Notice text={error} tone="error" />}
        {done ? <Notice text="Đã đặt lại mật khẩu. Hãy đăng nhập bằng mật khẩu mới." /> : (
          <>
            <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="ten@email.com" editable={!sent} />
            {sent && (
              <>
                <Field label="Mã xác nhận" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} placeholder="6 chữ số" />
                <Field label="Mật khẩu mới" value={next} onChangeText={setNext} secureTextEntry />
                <Field label="Nhập lại mật khẩu mới" value={confirm} onChangeText={setConfirm} secureTextEntry />
              </>
            )}
          </>
        )}
      </Card>
      <View style={[s.row, { gap: 10 }]}>
        <Button title="Quay lại" variant="outline" onPress={() => goBack("/login")} style={{ flex: 1 }} />
        {!done && <Button title={sent ? "Đặt mật khẩu" : "Gửi mã"} onPress={() => void (sent ? reset() : send())} loading={saving} style={{ flex: 1 }} />}
      </View>
    </ScrollView>
  );
}
