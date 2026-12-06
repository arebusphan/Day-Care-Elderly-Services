import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Text, TextInput } from "@/components/AppText";
import { Badge, Button, Card, Chips, colors, Empty, Field, Loading, Notice, s, Segments } from "@/components/ui";
import { staffExtraApi } from "@/lib/services3";
import { money } from "@/lib/types2";
import { isLowStock, type MedicalSupply } from "@/lib/types3";

type Filter = "all" | "low";
const dmy = (v: string) => { const d = new Date(v); return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`; };
const expiringSoon = (v: string | null) => !!v && new Date(v).getTime() - Date.now() < 30 * 86400000;

/** Staff › Vật tư y tế: xem tồn kho, tìm, lọc sắp hết, nhập / xuất kho (cùng API với web) */
export default function Supplies() {
  const [items, setItems] = useState<MedicalSupply[] | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [adjust, setAdjust] = useState<MedicalSupply | null>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const r = await staffExtraApi.supplies({ search: search || undefined, isLowStock: filter === "low" ? true : undefined });
      setItems(r.items);
    } catch (err) { setError(err instanceof Error ? err.message : "Không tải được vật tư."); setItems([]); }
  }, [filter, search]);
  useEffect(() => { void load(); }, [load]);
  // Gõ xong 0,4 giây mới tìm
  useEffect(() => { const t = setTimeout(() => setSearch(q.trim()), 400); return () => clearTimeout(t); }, [q]);

  const low = (items ?? []).filter(isLowStock).length;
  return (
    <>
      <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={false} onRefresh={() => void load()} />}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#fff", borderRadius: 14, borderWidth: 1.5, borderColor: "#cbd5e1", paddingHorizontal: 13, minHeight: 44, marginBottom: 12 }}>
          <Ionicons name="search" size={18} color={colors.faint} />
          <TextInput value={q} onChangeText={setQ} placeholder="Tìm vật tư" placeholderTextColor="#94a3b8" style={{ flex: 1, paddingVertical: 10, fontSize: 14.5, color: colors.text }} />
        </View>
        <Chips value={filter} onChange={setFilter} options={[{ value: "all", label: "Tất cả" }, { value: "low", label: filter === "low" ? `Sắp hết ${items?.length ?? 0}` : "Sắp hết" }]} />
        {!!error && <Notice text={error} tone="error" />}
        {!!notice && <Notice text={notice} />}
        {filter === "all" && low > 0 && <Notice tone="warn" text={`${low} vật tư đang dưới mức tối thiểu.`} />}
        {items === null ? <Loading /> : items.length === 0 ? <Empty text={search ? "Không tìm thấy vật tư." : "Chưa có vật tư."} /> : items.map((it) => {
          const lowStock = isLowStock(it);
          return (
            <Card key={it.supplyId} style={{ padding: 12 }}>
              <View style={[s.row, { justifyContent: "space-between", alignItems: "flex-start" }]}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: "700", color: colors.text, fontSize: 14.5 }}>{it.supplyName}</Text>
                  <Text style={[s.muted, { marginTop: 2 }]}>Tối thiểu {it.minimumStock} {it.unit} · {money(it.unitPrice)}/{it.unit}</Text>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={{ fontSize: 20, fontWeight: "800", color: lowStock ? colors.danger : colors.text }}>{it.quantityInStock}</Text>
                  <Text style={s.muted}>{it.unit}</Text>
                </View>
              </View>
              <View style={[s.row, { justifyContent: "space-between", marginTop: 8 }]}>
                <View style={[s.row, { gap: 6, flexWrap: "wrap", flex: 1 }]}>
                  {lowStock ? <Badge text="Sắp hết" tone="red" /> : <Badge text="Đủ dùng" tone="green" />}
                  {!!it.expiryDate && <Badge text={`HSD ${dmy(it.expiryDate)}`} tone={expiringSoon(it.expiryDate) ? "orange" : "gray"} />}
                </View>
                <Button small variant="outline" icon="swap-vertical" title="Nhập / xuất" onPress={() => { setNotice(""); setAdjust(it); }} />
              </View>
            </Card>
          );
        })}
      </ScrollView>
      <AdjustModal supply={adjust} onClose={() => setAdjust(null)} onDone={(msg) => { setAdjust(null); setNotice(msg); void load(); }} />
    </>
  );
}

function AdjustModal({ supply, onClose, onDone }: { supply: MedicalSupply | null; onClose: () => void; onDone: (msg: string) => void }) {
  const [mode, setMode] = useState<"out" | "in">("out");
  const [qty, setQty] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { if (supply) { setMode("out"); setQty(""); setNotes(""); setError(""); } }, [supply]);

  const submit = async () => {
    if (!supply) return;
    const n = Number(qty.replace(",", "."));
    if (!n || n <= 0) { setError("Nhập số lượng lớn hơn 0."); return; }
    if (mode === "out" && n > supply.quantityInStock) { setError(`Chỉ còn ${supply.quantityInStock} ${supply.unit}.`); return; }
    setSaving(true); setError("");
    try {
      const r = await staffExtraApi.adjustStock(supply.supplyId, mode === "in" ? n : -n, notes.trim() || undefined);
      onDone(`Đã ${mode === "in" ? "nhập" : "xuất"} ${n} ${supply.unit} ${supply.supplyName}. Còn ${r.quantityInStock}.`);
    } catch (err) { setError(err instanceof Error ? err.message : "Không cập nhật được tồn kho."); }
    finally { setSaving(false); }
  };

  return (
    <Modal visible={!!supply} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(15,23,42,0.4)" }}>
        <View style={{ backgroundColor: "#fff", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, paddingTop: 10 }}>
          <View style={{ alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: "#cbd5e1", marginBottom: 12 }} />
          <View style={[s.row, { justifyContent: "space-between", marginBottom: 4 }]}>
            <Text style={{ fontSize: 18, fontWeight: "800", color: colors.text, flex: 1 }} numberOfLines={1}>{supply?.supplyName}</Text>
            <Pressable onPress={onClose} hitSlop={8}><Ionicons name="close" size={22} color={colors.muted} /></Pressable>
          </View>
          <Text style={[s.muted, { marginBottom: 12 }]}>Tồn kho: {supply?.quantityInStock} {supply?.unit}</Text>
          <Segments value={mode} onChange={setMode} items={[{ value: "out", label: "Xuất dùng" }, { value: "in", label: "Nhập thêm" }]} />
          <View style={{ height: 12 }} />
          {!!error && <Notice text={error} tone="error" />}
          <Field label={`Số lượng (${supply?.unit ?? ""})`} value={qty} onChangeText={setQty} keyboardType="decimal-pad" />
          <Field label="Ghi chú (không bắt buộc)" value={notes} onChangeText={setNotes} placeholder={mode === "out" ? "VD: thay băng cho cụ Lan" : "VD: nhập lô mới"} />
          <View style={s.row}>
            <Button title="Hủy" variant="outline" onPress={onClose} style={{ flex: 1 }} />
            <Button title={mode === "in" ? "Nhập kho" : "Xuất kho"} onPress={() => void submit()} loading={saving} style={{ flex: 2 }} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
