import React from "react";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Image, Pressable, View } from "react-native";
import { Text } from "./AppText";
import { careTypeLabels, dataFieldLabels, formatField, HIDDEN_FIELDS, readWarnings } from "@/lib/labels";
import { timeLabel } from "@/lib/api";
import type { CareLogEntry } from "@/lib/types";
import { Badge, colors, s } from "./ui";

/** Hiện 1 mục care log: loại, giờ, nội dung, chỉ số (nhãn tiếng Việt), cảnh báo, ảnh */
export function EntryCard({ entry, action, onOpenPhoto }: { entry: CareLogEntry; action?: React.ReactNode; onOpenPhoto?: (url: string) => void }) {
  const warnings = readWarnings(entry.data);
  const fields = Object.entries(entry.data ?? {}).filter(([k, v]) => !HIDDEN_FIELDS.has(k) && v !== null && v !== undefined && v !== "");
  return (
    <View style={[s.card, { padding: 12 }]}>
      <View style={[s.row, { justifyContent: "space-between" }]}>
        <View style={s.row}>
          <Badge text={careTypeLabels[entry.careType] ?? entry.careType} tone="teal" />
          {entry.isInternal && <Badge text="Nội bộ" tone="orange" />}
        </View>
        <View style={s.row}>
          <Text style={s.muted}>{timeLabel(entry.recordedAt)}</Text>
          {action}
        </View>
      </View>
      <Text style={{ marginTop: 8, fontSize: 14.5, lineHeight: 21, color: colors.text }}>{entry.description}</Text>
      {!!entry.notes && <Text style={{ marginTop: 4, color: "#475569" }}>{entry.notes}</Text>}
      {warnings.length > 0 && (
        <View style={{ marginTop: 8, backgroundColor: "#fff1f2", borderRadius: 12, padding: 10, gap: 4 }}>
          {warnings.map((w) => <View key={w} style={[s.row, { gap: 6, alignItems: "flex-start" }]}><Ionicons name="warning-outline" size={15} color="#e11d48" /><Text style={{ color: "#be123c", fontSize: 13, flex: 1 }}>{w}</Text></View>)}
        </View>
      )}
      {fields.length > 0 && (
        <View style={{ marginTop: 8, flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {fields.map(([k, v]) => <Text key={k} style={{ fontSize: 12, color: "#334155", backgroundColor: "#f1f5f9", borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4, fontWeight: "600" }}>{dataFieldLabels[k]?.label ?? k}: {formatField(k, v)}</Text>)}
        </View>
      )}
      {entry.photos?.length > 0 && (
        <View style={{ marginTop: 8, flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {entry.photos.map((p) => (
            <Pressable key={p.photoId} onPress={() => onOpenPhoto?.(p.url)}>
              <Image source={{ uri: p.url }} style={{ width: 76, height: 76, borderRadius: 12, backgroundColor: "#e2e8f0" }} />
            </Pressable>
          ))}
        </View>
      )}
      <Text style={[s.muted, { marginTop: 6, fontSize: 12 }]}>Ghi bởi {entry.staffName || "Nhân viên"}</Text>
    </View>
  );
}
