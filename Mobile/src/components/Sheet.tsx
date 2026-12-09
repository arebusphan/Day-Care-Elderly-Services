import React, { useEffect, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from "react-native";
import { Text } from "./AppText";
import { Button, Field, Notice, s } from "./ui";

/**
 * Hộp thoại dưới màn hình: xác nhận, hoặc xác nhận kèm 1 ô nhập (lý do bỏ qua, kết quả xử lý sự cố...).
 * Dùng thay Alert.alert vì Alert có nút không chạy trên bản web.
 */
export function Sheet({
  visible, title, message, inputLabel, inputPlaceholder, confirmText = "Xác nhận", danger, onCancel, onConfirm,
}: {
  visible: boolean;
  title: string;
  message?: string;
  inputLabel?: string;
  inputPlaceholder?: string;
  confirmText?: string;
  danger?: boolean;
  onCancel: () => void;
  onConfirm: (text: string) => Promise<void> | void;
}) {
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { if (visible) { setText(""); setError(""); setSaving(false); } }, [visible]);

  const confirm = async () => {
    if (inputLabel && !text.trim()) { setError(`Vui lòng nhập ${inputLabel.toLowerCase()}.`); return; }
    setSaving(true); setError("");
    try { await onConfirm(text.trim()); }
    catch (err) { setError(err instanceof Error ? err.message : "Có lỗi xảy ra."); }
    finally { setSaving(false); }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(15,23,42,0.4)" }}>
        <View style={{ backgroundColor: "#fff", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, paddingTop: 10 }}>
          <View style={{ alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: "#cbd5e1", marginBottom: 14 }} />
          <Text style={{ fontSize: 18, fontWeight: "800", color: "#0f172a", marginBottom: 6 }}>{title}</Text>
          {!!message && <Text style={[s.muted, { marginBottom: 12, fontSize: 14 }]}>{message}</Text>}
          {!!error && <Notice text={error} tone="error" />}
          {!!inputLabel && <Field label={inputLabel} value={text} onChangeText={setText} placeholder={inputPlaceholder} multiline autoFocus />}
          <View style={[s.row, { marginTop: 4 }]}>
            <Button title="Hủy" variant="outline" onPress={onCancel} style={{ flex: 1 }} />
            <Button title={confirmText} variant={danger ? "danger" : "primary"} onPress={() => void confirm()} loading={saving} style={{ flex: 2 }} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Màn hình nhỏ bật lên từ dưới để xem chi tiết (chỉ đọc). Chạm nền tối hoặc nút Đóng để tắt. */
export function InfoSheet({ visible, title, subtitle, onClose, children }: {
  visible: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children?: React.ReactNode;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable onPress={onClose} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(15,23,42,0.4)" }} />
        <View style={{ backgroundColor: "#fff", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, paddingTop: 10, maxHeight: "80%" }}>
          <View style={{ alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: "#cbd5e1", marginBottom: 14 }} />
          <Text style={{ fontSize: 18, fontWeight: "800", color: "#0f172a" }}>{title}</Text>
          {!!subtitle && <Text style={[s.muted, { marginTop: 2, fontSize: 13.5 }]}>{subtitle}</Text>}
          <ScrollView style={{ marginTop: 8 }} contentContainerStyle={{ paddingBottom: 8 }}>{children}</ScrollView>
          <Button title="Đóng" variant="outline" onPress={onClose} style={{ marginTop: 8 }} />
        </View>
      </View>
    </Modal>
  );
}
