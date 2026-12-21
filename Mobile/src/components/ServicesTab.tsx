import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { Text } from "@/components/AppText";
import { Sheet } from "@/components/Sheet";
import { Badge, Button, Card, colors, Empty, Loading, Notice, s, Section } from "@/components/ui";
import { api } from "@/lib/api";

interface AddonItem {
  addServiceId: number; serviceName: string; isRecorded: boolean; careLogId: number | null;
  priceAmount: number; priceUnit: string; paymentStatus: string | null;
}

const money = (v: number) => `${v.toLocaleString("vi-VN")}đ`;
const stripe = (color: string) => ({ padding: 12, marginBottom: 8, borderLeftWidth: 4, borderLeftColor: color });

/** Dịch vụ thêm của 1 cụ trong hôm nay: đánh dấu đã dùng, xác nhận đã thu tiền (giống tab trên web) */
export function ServicesTab({ elderlyId, closed, onChanged }: { elderlyId: number; closed: boolean; onChanged: () => void }) {
  const [items, setItems] = useState<AddonItem[] | null>(null);
  const [ask, setAsk] = useState<{ kind: "use" | "paid"; item: AddonItem } | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      const now = new Date();
      const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      setItems(await api.get<AddonItem[]>(`/api/staff/care-logs/${elderlyId}/additional-services`, { date }));
    } catch (err) { setItems([]); setError(err instanceof Error ? err.message : "Không tải được dịch vụ thêm."); }
  }, [elderlyId]);
  useEffect(() => { void load(); }, [load]);

  if (items === null) return <Loading />;
  const used = items.filter((x) => x.isRecorded);
  const rest = items.filter((x) => !x.isRecorded);
  const price = (x: AddonItem) => `${money(x.priceAmount)}${x.priceUnit ? ` · ${x.priceUnit}` : ""}`;

  return (
    <>
      {!!error && <Notice text={error} tone="error" />}
      {!!notice && <Notice text={notice} />}
      <Section title="Đã dùng hôm nay" />
      {used.length === 0 ? <Empty text="Chưa dùng dịch vụ nào." /> : used.map((x) => (
        <Card key={x.addServiceId} style={stripe(x.paymentStatus === "Pending" ? "#d97706" : colors.ok)}>
          <View style={[s.row, { gap: 10 }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: "700", color: colors.text, fontSize: 13.5 }}>{x.serviceName}</Text>
              <Text style={s.muted}>{money(x.priceAmount)}{x.paymentStatus === "Pending" ? " · chưa thu" : ""}</Text>
            </View>
            {x.paymentStatus === "Pending"
              ? <Button small title="Đã thu tiền" onPress={() => setAsk({ kind: "paid", item: x })} />
              : <Badge text={x.paymentStatus === "Paid" ? "Đã thu" : "Trong gói"} tone="green" />}
          </View>
        </Card>
      ))}
      <Section title="Dịch vụ của trung tâm" />
      {rest.length === 0 ? <Empty text="Không còn dịch vụ nào chưa ghi." /> : rest.map((x) => (
        <Card key={x.addServiceId} style={{ padding: 12, marginBottom: 8 }}>
          <View style={[s.row, { gap: 10 }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: "600", color: colors.text, fontSize: 13.5 }}>{x.serviceName}</Text>
              <Text style={s.muted}>{price(x)}</Text>
            </View>
            {!closed && <Button small title="Đã dùng" variant="soft" onPress={() => setAsk({ kind: "use", item: x })} />}
          </View>
        </Card>
      ))}
      <Sheet
        visible={!!ask}
        title={ask?.kind === "paid" ? "Xác nhận đã thu tiền?" : "Đánh dấu đã dùng?"}
        message={ask ? `${ask.item.serviceName} · ${money(ask.item.priceAmount)}. ${ask.kind === "paid" ? "Khoản này được lưu vào lịch sử thanh toán." : "Gia đình sẽ thấy trong hóa đơn và hiện chưa hủy được."}` : undefined}
        onCancel={() => setAsk(null)}
        onConfirm={async () => {
          if (!ask) return;
          setError(""); setNotice("");
          if (ask.kind === "use") await api.post(`/api/staff/care-logs/${elderlyId}/additional-services`, { addServiceId: ask.item.addServiceId });
          else await api.post(`/api/staff/care-logs/additional-services/${ask.item.careLogId}/confirm-payment`, {});
          setNotice(ask.kind === "use" ? `Đã ghi nhận "${ask.item.serviceName}".` : "Đã xác nhận thu tiền.");
          setAsk(null);
          await load();
          onChanged();
        }}
      />
    </>
  );
}
