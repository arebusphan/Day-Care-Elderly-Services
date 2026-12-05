import React from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View, type TextInputProps, type ViewStyle } from "react-native";
import { Text, TextInput } from "./AppText";
import Ionicons from "@expo/vector-icons/Ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export const colors = {
  primary: "#0d9488",
  primaryDark: "#0f766e",
  primarySoft: "#ccfbf1",
  primaryTint: "#f0fdfa",
  text: "#0f172a",
  muted: "#64748b",
  faint: "#94a3b8",
  border: "#e2e8f0",
  line: "#edf1f5",
  bg: "#f4f7f8",
  card: "#ffffff",
  danger: "#e11d48",
  dangerSoft: "#ffe4e6",
  warn: "#b45309",
  warnSoft: "#fef3c7",
  ok: "#047857",
  okSoft: "#d1fae5",
  blue: "#1d4ed8",
  blueSoft: "#dbeafe",
  violet: "#6d28d9",
  violetSoft: "#ede9fe",
};

/** Bóng đổ nhẹ cho thẻ (giống bản Figma) */
export const shadow: ViewStyle = { shadowColor: "#0f172a", shadowOpacity: 0.05, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 1 };

type IconName = React.ComponentProps<typeof Ionicons>["name"];

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle | ViewStyle[] }) {
  return <View style={[s.card, style]}>{children}</View>;
}

type ButtonVariant = "primary" | "outline" | "danger" | "dark" | "soft" | "dangerOutline";
type ButtonProps = { title: string; onPress: () => void; variant?: ButtonVariant; icon?: IconName; disabled?: boolean; loading?: boolean; small?: boolean; style?: ViewStyle };
const BTN: Record<ButtonVariant, [bg: string, fg: string, border: string]> = {
  primary: [colors.primary, "#fff", colors.primary],
  outline: ["#fff", colors.text, colors.border],
  danger: [colors.danger, "#fff", colors.danger],
  dark: ["#1e293b", "#fff", "#1e293b"],
  soft: [colors.primarySoft, colors.primaryDark, colors.primarySoft],
  dangerOutline: ["#fff", colors.danger, "#fecdd3"],
};
export function Button({ title, onPress, variant = "primary", icon, disabled, loading, small, style }: ButtonProps) {
  const [bg, fg, border] = BTN[variant];
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [s.button, small && s.buttonSmall, { backgroundColor: bg, borderColor: border, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 }, style]}
    >
      {loading ? <ActivityIndicator color={fg} /> : (
        <View style={[s.row, { gap: 7 }]}>
          {!!icon && <Ionicons name={icon} size={small ? 15 : 17} color={fg} />}
          <Text style={[s.buttonText, small && { fontSize: 13 }, { color: fg }]}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
}

export type Tone = "gray" | "green" | "orange" | "red" | "teal" | "blue" | "violet" | "pink";
export const toneColors: Record<Tone, [bg: string, fg: string]> = {
  gray: ["#f1f5f9", "#475569"], green: [colors.okSoft, colors.ok], orange: [colors.warnSoft, colors.warn], red: [colors.dangerSoft, colors.danger],
  teal: [colors.primarySoft, colors.primaryDark], blue: [colors.blueSoft, colors.blue], violet: [colors.violetSoft, colors.violet], pink: ["#fce7f3", "#be185d"],
};
export function Badge({ text, tone = "gray" }: { text: string; tone?: Tone }) {
  const [bg, fg] = toneColors[tone];
  return <View style={[s.badge, { backgroundColor: bg }]}><Text style={[s.badgeText, { color: fg }]}>{text}</Text></View>;
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput placeholderTextColor={colors.faint} {...props} style={[s.input, props.multiline && { minHeight: 84, textAlignVertical: "top" }, props.style]} />
    </View>
  );
}

/** Hàng nút chọn 1 (loại ghi nhận, loại sự cố...) */
export function Chips<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={s.chips}>
      {options.map((o) => (
        <Pressable key={o.value} onPress={() => onChange(o.value)} style={[s.chip, value === o.value && s.chipActive]}>
          <Text style={[s.chipText, value === o.value && { color: "#fff" }]}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Thanh tab trong 1 màn (Lịch / Nhật ký / Chỉ số / Sự cố): nền xám, mục đang chọn nền trắng */
export function Segments<T extends string>({ items, value, onChange }: { items: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={s.segTrack}>
      {items.map((it) => (
        <Pressable key={it.value} onPress={() => onChange(it.value)} style={[s.segment, value === it.value && s.segmentActive]}>
          <Text numberOfLines={1} style={[s.segmentText, value === it.value && { color: colors.primaryDark }]}>{it.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Notice({ text, tone = "ok", icon: customIcon }: { text: string; tone?: "ok" | "error" | "warn" | "info"; icon?: IconName }) {
  const [bg, fg, defIcon]: [string, string, IconName] = tone === "ok" ? [colors.okSoft, colors.ok, "checkmark-circle-outline"]
    : tone === "warn" ? [colors.warnSoft, colors.warn, "alert-circle-outline"]
    : tone === "info" ? [colors.primarySoft, colors.primaryDark, "shield-checkmark-outline"]
    : [colors.dangerSoft, colors.danger, "warning-outline"];
  const icon = customIcon ?? defIcon;
  return (
    <View style={[s.notice, { backgroundColor: bg }]}>
      <Ionicons name={icon} size={18} color={fg} style={{ marginTop: 1 }} />
      <Text style={{ color: fg, fontSize: 13.5, lineHeight: 19, flex: 1, fontWeight: "500" }}>{text}</Text>
    </View>
  );
}

export const Loading = () => <View style={{ padding: 32 }}><ActivityIndicator color={colors.primary} /></View>;
export const Empty = ({ text }: { text: string }) => <Text style={s.empty}>{text}</Text>;
export const Muted = ({ children }: { children: React.ReactNode }) => <Text style={s.muted}>{children}</Text>;
export const Title = ({ children }: { children: React.ReactNode }) => <Text style={s.title}>{children}</Text>;

export const s = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 14, marginBottom: 12, shadowColor: "#0f172a", shadowOpacity: 0.04, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  button: { minHeight: 44, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  buttonSmall: { minHeight: 34, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10 },
  buttonText: { fontSize: 14, fontWeight: "600" },
  badge: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, alignSelf: "flex-start" },
  badgeText: { fontSize: 12, fontWeight: "600" },
  label: { fontSize: 13, fontWeight: "600", color: "#334155", marginBottom: 6 },
  input: { borderWidth: 1.5, borderColor: "#cbd5e1", borderRadius: 12, paddingHorizontal: 13, paddingVertical: 11, minHeight: 44, fontSize: 14.5, color: colors.text, backgroundColor: "#fff" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  chip: { borderWidth: 1.5, borderColor: colors.border, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 7, backgroundColor: "#fff" },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 13, color: "#334155", fontWeight: "600" },
  segTrack: { flexDirection: "row", backgroundColor: "#eef2f4", borderRadius: 12, padding: 4, gap: 4 },
  segment: { flex: 1, alignItems: "center", borderRadius: 9, paddingHorizontal: 4, paddingVertical: 8 },
  segmentActive: { backgroundColor: "#fff", shadowColor: "#0f172a", shadowOpacity: 0.12, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  segmentText: { fontSize: 13, fontWeight: "600", color: "#475569" },
  notice: { flexDirection: "row", gap: 9, alignItems: "flex-start", borderRadius: 12, paddingVertical: 11, paddingHorizontal: 13, marginBottom: 12 },
  empty: { textAlign: "center", color: colors.muted, paddingVertical: 24, fontSize: 14 },
  muted: { color: colors.muted, fontSize: 12.5 },
  title: { fontSize: 17, fontWeight: "700", color: colors.text },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
});

/* ---------- Thành phần gọn cho bản UI mới ---------- */

const AVATAR_COLORS: [string, string][] = [["#fde68a", "#92400e"], ["#bfdbfe", "#1e40af"], ["#fecdd3", "#9f1239"], ["#bbf7d0", "#166534"], ["#ddd6fe", "#5b21b6"], ["#fed7aa", "#9a3412"]];
/** Vòng tròn chữ cái cuối tên, màu cố định theo tên (giống bản Figma) */
export function Avatar({ name, active = true, size = 40 }: { name: string; active?: boolean; size?: number }) {
  const parts = name.split("·")[0].replace(/\(.*?\)/g, "").trim().split(/\s+/).filter((p) => /^\p{L}/u.test(p));
  const initial = (parts[parts.length - 1]?.[0] ?? "?").toUpperCase();
  const key = parts.join(" ") || name;
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const [bg, fg] = active ? AVATAR_COLORS[h % AVATAR_COLORS.length] : ["#f1f5f9", colors.muted];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ color: fg, fontWeight: "700", fontSize: size * 0.42 }}>{initial}</Text>
    </View>
  );
}

/** Ô vuông bo góc chứa icon (thông báo, menu, chỉ số) */
export function IconTile({ icon, tone = "teal", size = 40, iconSize }: { icon: IconName; tone?: Tone; size?: number; iconSize?: number }) {
  const [bg, fg] = toneColors[tone];
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: bg, alignItems: "center", justifyContent: "center" }}>
      <Ionicons name={icon} size={iconSize ?? Math.round(size * 0.5)} color={fg} />
    </View>
  );
}

/**
 * Đầu màn hình xanh ngọc (Tổng quan): avatar + lời chào + chuông, phần dưới tùy màn.
 * Có 2 vòng tròn mờ trang trí như bản Figma.
 */
export const GRADIENT = ["#0d9488", "#14b8a6", "#5eead4"] as const;
export function Hero({ name, caption, unread = 0, onBell, children, bottomSpace = 22 }: { name: string; caption?: string; unread?: number; onBell?: () => void; children?: React.ReactNode; bottomSpace?: number }) {
  const insets = useSafeAreaInsets();
  return (
    <LinearGradient colors={GRADIENT} locations={[0, 0.55, 1]} start={{ x: 0.33, y: 0 }} end={{ x: 0.67, y: 1 }} style={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: bottomSpace, overflow: "hidden" }}>
      <View style={{ position: "absolute", right: -40, top: -30, width: 180, height: 180, borderRadius: 90, backgroundColor: "rgba(255,255,255,0.12)" }} />
      <View style={{ position: "absolute", left: -30, bottom: -60, width: 140, height: 140, borderRadius: 70, backgroundColor: "rgba(255,255,255,0.08)" }} />
      <View style={[s.row, { justifyContent: "space-between" }]}>
        <View style={[s.row, { gap: 10, flex: 1 }]}>
          <Avatar name={name} size={42} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: "rgba(255,255,255,0.85)", fontSize: 13 }}>{caption ?? "Xin chào,"}</Text>
            <Text style={{ color: "#fff", fontSize: 18, fontWeight: "700" }} numberOfLines={1}>{name}</Text>
          </View>
        </View>
        {onBell && (
          <Pressable onPress={onBell} hitSlop={8} style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.2)", alignItems: "center", justifyContent: "center" }}>
            <Ionicons name="notifications-outline" size={21} color="#fff" />
            {unread > 0 && <View style={{ position: "absolute", top: 6, right: 7, width: 12, height: 12, borderRadius: 6, backgroundColor: "#f43f5e", borderWidth: 2, borderColor: "#14b8a6" }} />}
          </Pressable>
        )}
      </View>
      {children}
    </LinearGradient>
  );
}

/** Lời chào cũ (giữ để không vỡ màn nào còn dùng) */
export function Greeting({ name, unread = 0, onBell }: { name: string; unread?: number; onBell?: () => void }) {
  return <Hero name={name} unread={unread} onBell={onBell} />;
}

/** Ô số liệu: icon trong ô màu + số lớn + nhãn */
export function StatTile({ icon, value, label, sub, tone = "teal", onPress }: { icon: IconName; value: string | number; label: string; sub?: string; tone?: Tone; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={[s.card, { flex: 1, marginBottom: 0, padding: 12 }]}>
      <IconTile icon={icon} tone={tone} size={34} iconSize={18} />
      <Text style={{ fontSize: 22, fontWeight: "800", color: colors.text, marginTop: 6 }}>{value}</Text>
      <Text style={{ fontSize: 12.5, fontWeight: "600", color: colors.text }}>{label}</Text>
      {!!sub && <Text style={{ fontSize: 12, color: colors.muted }}>{sub}</Text>}
    </Pressable>
  );
}

/** Lưới lối tắt 4 cột: ô icon màu + nhãn */
export function QuickActions({ items }: { items: { icon: IconName; label: string; tone: Tone; onPress: () => void }[] }) {
  return (
    <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
      {items.map((it) => (
        <Pressable key={it.label} onPress={it.onPress} style={({ pressed }) => ({ flex: 1, alignItems: "center", gap: 6, opacity: pressed ? 0.7 : 1 })}>
          <IconTile icon={it.icon} tone={it.tone} size={52} iconSize={24} />
          <Text style={{ fontSize: 11.5, fontWeight: "600", color: "#334155", textAlign: "center" }}>{it.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Thanh tiến độ */
export function Progress({ value, total, color = colors.primary }: { value: number; total: number; color?: string }) {
  const pct = total > 0 ? Math.min(100, Math.round((value / total) * 100)) : 0;
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: "#e2e8f0", overflow: "hidden" }}>
      <View style={{ width: `${pct}%`, height: 8, borderRadius: 4, backgroundColor: color }} />
    </View>
  );
}

/** Tiêu đề nhóm nội dung (+ liên kết bên phải) */
export const Section = ({ title, right, action, onAction }: { title: string; right?: React.ReactNode; action?: string; onAction?: () => void }) => (
  <View style={[s.row, { justifyContent: "space-between", marginTop: 6, marginBottom: 10, marginHorizontal: 2 }]}>
    <Text style={{ fontSize: 16, fontWeight: "700", color: colors.text }}>{title}</Text>
    {right ?? (action ? <Pressable onPress={onAction} hitSlop={8}><Text style={{ fontSize: 13, fontWeight: "600", color: colors.primaryDark }}>{action}</Text></Pressable> : null)}
  </View>
);

/** Một mốc trên dòng thời gian: chấm tròn + giờ · tên + nhãn trạng thái */
export function TimelineItem({ time, title, sub, state, badge, last, strong }: { time?: string; title: string; sub?: string; state: "done" | "now" | "todo"; badge?: React.ReactNode; last?: boolean; strong?: boolean }) {
  return (
    <View style={{ flexDirection: "row", gap: 10 }}>
      <View style={{ alignItems: "center", width: 14 }}>
        <View style={[{ width: 12, height: 12, borderRadius: 6, marginTop: 4, borderWidth: 2.5, borderColor: "#cbd5e1", backgroundColor: "#fff" },
          state === "done" && { backgroundColor: colors.primary, borderColor: colors.primary },
          state === "now" && { borderColor: colors.primary, outlineColor: colors.primarySoft, outlineWidth: 4, outlineStyle: "solid" }]} />
        {!last && <View style={{ flex: 1, width: 2, backgroundColor: "#e2e8f0", marginTop: 2 }} />}
      </View>
      <View style={{ flex: 1, paddingBottom: last ? 0 : 14 }}>
        <View style={[s.row, { justifyContent: "space-between", alignItems: "flex-start" }]}>
          <Text style={{ flex: 1, fontSize: 14, color: colors.text, fontWeight: strong ? "700" : "400" }}>{!!time && <Text style={{ fontWeight: "700" }}>{time} · </Text>}{title}</Text>
          {badge}
        </View>
        {!!sub && <Text style={[s.muted, { marginTop: 2 }]}>{sub}</Text>}
      </View>
    </View>
  );
}

/** Dòng "nhãn — giá trị" (hồ sơ, hóa đơn) */
export function KeyValue({ label, value, last }: { label: string; value: React.ReactNode; last?: boolean }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 9, borderBottomWidth: last ? 0 : 1, borderStyle: "dashed", borderColor: colors.border }}>
      <Text style={{ fontSize: 14, color: colors.muted }}>{label}</Text>
      {typeof value === "string" ? <Text style={{ fontSize: 14, fontWeight: "600", color: colors.text, textAlign: "right", flexShrink: 1 }}>{value}</Text> : value}
    </View>
  );
}

/** Dòng danh sách: avatar/icon trái, tên + 1 dòng phụ, phần phải */
export function ListRow({ left, title, sub, subTone, right, onPress, last }: { left?: React.ReactNode; title: string; sub?: string; subTone?: string; right?: React.ReactNode; onPress?: () => void; last?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: last ? 0 : 1, borderColor: "#f1f5f9", opacity: pressed ? 0.7 : 1 }]}>
      {left}
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, fontWeight: "600", color: colors.text }} numberOfLines={1}>{title}</Text>
        {!!sub && <Text style={{ fontSize: 13, color: subTone ?? colors.muted, marginTop: 1 }} numberOfLines={1}>{sub}</Text>}
      </View>
      {right}
    </Pressable>
  );
}

/** Menu dòng có icon trong ô xám (màn Tôi, menu hành động) */
export function MenuRow({ icon, label, onPress, danger, badge, value, last }: { icon: IconName; label: string; onPress: () => void; danger?: boolean; badge?: number | string; value?: string; last?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: last ? 0 : 1, borderColor: "#f1f5f9", opacity: pressed ? 0.7 : 1 }]}>
      <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: danger ? colors.dangerSoft : "#f1f5f9", alignItems: "center", justifyContent: "center" }}>
        <Ionicons name={icon} size={19} color={danger ? colors.danger : colors.primaryDark} />
      </View>
      <Text style={{ flex: 1, fontSize: 15, fontWeight: danger ? "700" : "600", color: danger ? colors.danger : colors.text }}>{label}</Text>
      {!!value && <Text style={s.muted}>{value}</Text>}
      {!!badge && <Badge text={String(badge)} tone="red" />}
      {!danger && <Ionicons name="chevron-forward" size={18} color={colors.faint} />}
    </Pressable>
  );
}
