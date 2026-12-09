import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { Text } from "./AppText";
import { Button, colors, s } from "./ui";
import { daysInMonth, dowOf, fmtVN, parseIso, todayVN, toIso } from "@/lib/dates";

const WEEK = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

type CalendarProps = {
  /** Các ngày đang chọn (YYYY-MM-DD) */
  selected: string[];
  onPick: (iso: string) => void;
  /** Ngày nhỏ nhất / lớn nhất được chọn */
  minDate?: string;
  maxDate?: string;
  /** Chủ nhật trung tâm nghỉ → không chọn được */
  disableSunday?: boolean;
  /** Tháng hiển thị ban đầu */
  initial?: string;
  /** Cho đổi nhanh năm/tháng (chọn ngày sinh) */
  yearPicker?: boolean;
};

/** Lịch tháng kiểu Việt Nam: tuần bắt đầu từ Thứ 2, Chủ nhật ở cột cuối, "Tháng M/YYYY" */
export function Calendar({ selected, onPick, minDate, maxDate, disableSunday, initial, yearPicker }: CalendarProps) {
  const start = initial || selected[0] || todayVN();
  const [[year, month], setYm] = useState<[number, number]>(() => { const [y, m] = parseIso(start); return [y, m]; });
  const [view, setView] = useState<"days" | "months" | "years">("days");
  const today = todayVN();

  const shift = (n: number) => { const t = year * 12 + (month - 1) + n; setYm([Math.floor(t / 12), (t % 12) + 1]); };
  const first = toIso(year, month, 1);
  const lead = (dowOf(first) + 6) % 7; // số ô trống đầu tháng (T2 = 0)
  const total = daysInMonth(year, month);
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: total }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);

  const prevOff = !!minDate && toIso(year, month, 1) <= minDate;
  const nextOff = !!maxDate && toIso(year, month, total) >= maxDate;
  const thisYear = parseIso(today)[0];
  const yearFrom = maxDate ? parseIso(maxDate)[0] : thisYear + 5;
  const yearTo = minDate ? parseIso(minDate)[0] : yearFrom - 110;
  const years = Array.from({ length: Math.max(1, yearFrom - yearTo + 1) }, (_, i) => yearFrom - i);

  return (
    <View>
      <View style={[s.row, { justifyContent: "space-between", marginBottom: 8 }]}>
        <Pressable onPress={() => shift(-1)} disabled={prevOff} hitSlop={8} style={{ padding: 6 }}><Ionicons name="chevron-back" size={20} color={prevOff ? "#cbd5e1" : colors.text} /></Pressable>
        <Pressable onPress={() => yearPicker && setView(view === "days" ? "years" : "days")} disabled={!yearPicker} hitSlop={6} style={[s.row, { gap: 4 }]}>
          <Text style={{ fontSize: 16, fontWeight: "700", color: colors.text }}>Tháng {month}/{year}</Text>
          {yearPicker && <Ionicons name={view === "days" ? "chevron-down" : "chevron-up"} size={16} color={colors.muted} />}
        </Pressable>
        <Pressable onPress={() => shift(1)} disabled={nextOff} hitSlop={8} style={{ padding: 6 }}><Ionicons name="chevron-forward" size={20} color={nextOff ? "#cbd5e1" : colors.text} /></Pressable>
      </View>

      {view === "years" && (
        <ScrollView style={{ maxHeight: 260 }} contentContainerStyle={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {years.map((y) => (
            <Pressable key={y} onPress={() => { setYm([y, month]); setView("months"); }} style={[chipBox, y === year && chipOn]}>
              <Text style={[chipText, y === year && { color: "#fff" }]}>{y}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
      {view === "months" && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
            <Pressable key={m} onPress={() => { setYm([year, m]); setView("days"); }} style={[chipBox, { width: "22%" }, m === month && chipOn]}>
              <Text style={[chipText, m === month && { color: "#fff" }]}>Tháng {m}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {view === "days" && (
        <>
          <View style={{ flexDirection: "row" }}>
            {WEEK.map((w) => <Text key={w} style={{ width: `${100 / 7}%`, textAlign: "center", fontSize: 12.5, fontWeight: "700", color: w === "CN" ? "#f87171" : colors.muted, paddingVertical: 6 }}>{w}</Text>)}
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
            {cells.map((d, i) => {
              if (d === null) return <View key={`b${i}`} style={{ width: `${100 / 7}%`, height: 42 }} />;
              const iso = toIso(year, month, d);
              const off = (!!minDate && iso < minDate) || (!!maxDate && iso > maxDate) || (!!disableSunday && dowOf(iso) === 0);
              const on = selected.includes(iso);
              const isToday = iso === today;
              return (
                <Pressable key={iso} disabled={off} onPress={() => onPick(iso)} style={{ width: `${100 / 7}%`, height: 42, alignItems: "center", justifyContent: "center" }}>
                  <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: on ? colors.primary : "transparent", borderWidth: isToday && !on ? 1.5 : 0, borderColor: colors.primary }}>
                    <Text style={{ fontSize: 14.5, fontWeight: on || isToday ? "700" : "500", color: on ? "#fff" : off ? "#cbd5e1" : dowOf(iso) === 0 ? "#f87171" : colors.text }}>{d}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </>
      )}
    </View>
  );
}

const chipBox = { borderWidth: 1.5, borderColor: colors.border, borderRadius: 12, paddingVertical: 9, paddingHorizontal: 12, backgroundColor: "#fff", alignItems: "center" as const };
const chipOn = { backgroundColor: colors.primary, borderColor: colors.primary };
const chipText = { fontSize: 13.5, fontWeight: "600" as const, color: "#334155" };

/**
 * Ô chọn 1 ngày: hiện dd/mm/yyyy, bấm vào mở lịch để chọn (không phải gõ tay).
 * `value` và kết quả `onChange` đều dạng YYYY-MM-DD.
 */
export function DateField({ label, value, onChange, minDate, maxDate, disableSunday, yearPicker, placeholder = "Chọn ngày" }: {
  label?: string; value: string; onChange: (iso: string) => void; minDate?: string; maxDate?: string; disableSunday?: boolean; yearPicker?: boolean; placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ marginBottom: 12 }}>
      {!!label && <Text style={s.label}>{label}</Text>}
      <Pressable onPress={() => setOpen(true)} style={[s.input, { flexDirection: "row", alignItems: "center", justifyContent: "space-between" }]}>
        <Text style={{ fontSize: 14.5, color: value ? colors.text : colors.faint }}>{value ? fmtVN(value) : placeholder}</Text>
        <Ionicons name="calendar-outline" size={20} color={colors.primaryDark} />
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, justifyContent: "flex-end" }}>
          <Pressable onPress={() => setOpen(false)} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(15,23,42,0.4)" }} />
          <View style={{ backgroundColor: "#fff", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, paddingTop: 10 }}>
            <View style={{ alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: "#cbd5e1", marginBottom: 12 }} />
            <Text style={{ fontSize: 17, fontWeight: "800", color: colors.text, marginBottom: 10 }}>{label ?? "Chọn ngày"}</Text>
            <Calendar selected={value ? [value] : []} initial={value || (yearPicker ? toIso(parseIso(todayVN())[0] - 70, 1, 1) : undefined)} minDate={minDate} maxDate={maxDate} disableSunday={disableSunday} yearPicker={yearPicker}
              onPick={(iso) => { onChange(iso); setOpen(false); }} />
            <Button title="Đóng" variant="outline" onPress={() => setOpen(false)} style={{ marginTop: 10 }} />
          </View>
        </View>
      </Modal>
    </View>
  );
}
