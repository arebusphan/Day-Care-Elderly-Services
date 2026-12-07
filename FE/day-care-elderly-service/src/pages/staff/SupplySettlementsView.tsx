import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Banknote,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  Package,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SearchableSelect } from "@/components/ui/searchable-select";
import type { SearchableSelectOption } from "@/components/ui/searchable-select";
import StatCard from "../../components/StatCard";
import incidentReportService from "../../services/incidentReportService";
import type { ElderlyOption, SupplyOption } from "../../services/incidentReportService";
import supplySettlementService, { PAYMENT_METHOD_LABEL } from "../../services/supplySettlementService";
import type {
  ElderlySupplySettlementGroup,
  PaymentMethod,
  SupplySettlementBoard,
} from "../../services/supplySettlementService";
import { formatDateTimeVN, formatDateVN, localToday } from "../../lib/date";

const money = (n: number) => `${n.toLocaleString("vi-VN")} đ`;
const fmtQty = (n: number) => n.toLocaleString("vi-VN", { maximumFractionDigits: 2 });
const fmtTime = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
};
const errMsg = (err: unknown, fallback: string) => {
  const data = (err as { response?: { data?: { message?: string; errors?: string[] } } })?.response?.data;
  if (data?.message && data.message !== "Dữ liệu không hợp lệ.") return data.message;
  if (data?.errors?.length) return data.errors.join("; ");
  return data?.message || fallback;
};

export function SupplySettlementsView() {
  const [date, setDate] = useState(localToday());
  const [includePreviousUnpaid, setIncludePreviousUnpaid] = useState(true);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [queueTab, setQueueTab] = useState<"pending" | "completed">("pending");

  const [board, setBoard] = useState<SupplySettlementBoard | null>(null);
  const [loading, setLoading] = useState(false);

  // Modal ghi nhận vật tư dùng trực tiếp cho người cao tuổi
  const [recordOpen, setRecordOpen] = useState(false);
  const [elderlyOptions, setElderlyOptions] = useState<ElderlyOption[]>([]);
  const [supplyOptions, setSupplyOptions] = useState<SupplyOption[]>([]);
  const [selectedElderlyId, setSelectedElderlyId] = useState("");
  const [pickSupplyId, setPickSupplyId] = useState("");
  const [pickQty, setPickQty] = useState("1");
  const [stagedItems, setStagedItems] = useState<{ supplyId: number; quantity: number }[]>([]);
  const [usageNotes, setUsageNotes] = useState("");
  const [savingUsage, setSavingUsage] = useState(false);

  // Modal xác nhận gia đình đã thanh toán tại trung tâm
  const [confirmTarget, setConfirmTarget] = useState<ElderlySupplySettlementGroup | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("Cash");
  const [paymentNote, setPaymentNote] = useState("");
  const [confirming, setConfirming] = useState(false);

  const loadBoard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await supplySettlementService.getBoard({
        date,
        includePreviousUnpaid,
        search: search || undefined,
      });
      if (res.success && res.data) {
        setBoard(res.data);
      } else {
        toast.error(res.message || "Không tải được danh sách thanh toán vật tư.");
      }
    } catch (err) {
      toast.error(errMsg(err, "Không tải được danh sách thanh toán vật tư."));
    } finally {
      setLoading(false);
    }
  }, [date, includePreviousUnpaid, search]);

  useEffect(() => {
    void loadBoard();
  }, [loadBoard]);

  useEffect(() => {
    const t = window.setTimeout(() => setSearch(searchInput.trim()), 350);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const loadDialogOptions = async () => {
    try {
      const [eldRes, supRes] = await Promise.all([
        incidentReportService.getElderlyOptions(),
        incidentReportService.getSupplyOptions(),
      ]);
      setElderlyOptions(eldRes.data ?? []);
      setSupplyOptions(supRes.data ?? []);
    } catch {
      toast.error("Không tải được danh sách người cao tuổi hoặc vật tư y tế.");
    }
  };

  const openRecordModal = () => {
    setSelectedElderlyId("");
    setPickSupplyId("");
    setPickQty("1");
    setStagedItems([]);
    setUsageNotes("");
    setRecordOpen(true);
    void loadDialogOptions();
  };

  const elderlySelectOptions = useMemo<SearchableSelectOption[]>(
    () =>
      elderlyOptions.map((e) => ({
        value: String(e.elderlyId),
        label: e.fullName,
        badge: e.memberCode,
        subLabel: e.mobilityStatus === "Support" ? "Cần hỗ trợ" : "Bình thường",
        keywords: `${e.memberCode} ${e.fullName}`,
      })),
    [elderlyOptions]
  );

  const supplySelectOptions = useMemo<SearchableSelectOption[]>(
    () =>
      supplyOptions.map((s) => ({
        value: String(s.supplyId),
        label: s.supplyName,
        badge: `Còn ${fmtQty(s.quantityInStock)} ${s.unit}`,
        badgeClassName: s.quantityInStock > 0 ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700",
        subLabel: `Đơn giá: ${money(s.unitPrice)} / ${s.unit}`,
        keywords: `${s.unit}`,
        disabled: s.quantityInStock <= 0,
      })),
    [supplyOptions]
  );

  const supplyById = (id: number) => supplyOptions.find((s) => s.supplyId === id);

  const stagedTotal = stagedItems.reduce(
    (sum, item) => sum + (supplyById(item.supplyId)?.unitPrice ?? 0) * item.quantity,
    0
  );

  const addStagedItem = () => {
    const qty = Number(pickQty);
    if (!pickSupplyId || !(qty > 0)) {
      return toast.error("Chọn vật tư và nhập số lượng lớn hơn 0.");
    }
    const id = Number(pickSupplyId);
    const supply = supplyById(id);
    if (!supply) return toast.error("Không tìm thấy vật tư đã chọn.");

    const currentQty = stagedItems.find((x) => x.supplyId === id)?.quantity ?? 0;
    if (currentQty + qty > supply.quantityInStock) {
      return toast.error(
        `Không đủ tồn kho: "${supply.supplyName}" chỉ còn ${fmtQty(supply.quantityInStock)} ${supply.unit}.`
      );
    }

    setStagedItems((prev) =>
      prev.some((x) => x.supplyId === id)
        ? prev.map((x) => (x.supplyId === id ? { ...x, quantity: x.quantity + qty } : x))
        : [...prev, { supplyId: id, quantity: qty }]
    );
    setPickQty("1");
  };

  const removeStagedItem = (supplyId: number) => {
    setStagedItems((prev) => prev.filter((x) => x.supplyId !== supplyId));
  };

  const submitDirectUsage = async () => {
    if (!selectedElderlyId) return toast.error("Vui lòng chọn người cao tuổi.");
    if (stagedItems.length === 0) return toast.error("Vui lòng thêm ít nhất một vật tư đã sử dụng.");

    setSavingUsage(true);
    try {
      const res = await supplySettlementService.recordDirectUsage({
        elderlyId: Number(selectedElderlyId),
        items: stagedItems,
        notes: usageNotes.trim() || undefined,
      });
      if (!res.success) throw new Error(res.message);
      toast.success(res.message || "Đã ghi nhận vật tư vào danh sách chờ thanh toán.");
      setRecordOpen(false);
      setQueueTab("pending");
      setDate(localToday());
      await loadBoard();
    } catch (err) {
      toast.error(errMsg(err, (err as Error)?.message || "Không ghi nhận được vật tư."));
    } finally {
      setSavingUsage(false);
    }
  };

  const openConfirmModal = (group: ElderlySupplySettlementGroup) => {
    setConfirmTarget(group);
    setPaymentMethod("Cash");
    setPaymentNote("");
  };

  const submitConfirmPayment = async () => {
    if (!confirmTarget) return;
    setConfirming(true);
    try {
      const res = await supplySettlementService.confirmPayment({
        elderlyId: confirmTarget.elderlyId,
        usageDate: confirmTarget.usageDate,
        transactionIds: confirmTarget.transactionIds,
        paymentMethod,
        paymentNote: paymentNote.trim() || undefined,
      });
      if (!res.success) throw new Error(res.message);
      toast.success(res.message || "Đã xác nhận gia đình thanh toán hoàn thành.");
      setConfirmTarget(null);
      await loadBoard();
    } catch (err) {
      toast.error(errMsg(err, (err as Error)?.message || "Không xác nhận được thanh toán."));
    } finally {
      setConfirming(false);
    }
  };

  const pendingGroups = board?.pendingGroups ?? [];
  const completedGroups = board?.completedGroups ?? [];
  const summary = board?.summary;
  const displayedGroups = queueTab === "pending" ? pendingGroups : completedGroups;
  const today = localToday();

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Thanh Toán Vật Tư Tại Trung Tâm</CardTitle>
          <CardDescription>
            Tổng hợp vật tư y tế đã dùng cho từng người cao tuổi trong ngày (từ sự cố và chăm sóc trực tiếp),
            chờ gia đình thanh toán tại quầy và xác nhận hoàn thành.
          </CardDescription>
          <CardAction className="flex flex-wrap gap-2">
            <Button onClick={openRecordModal}>
              <Plus /> Ghi nhận vật tư dùng
            </Button>
            <Button variant="outline" size="icon" onClick={loadBoard} title="Tải lại">
              {loading ? <Loader2 className="animate-spin" /> : <RefreshCw />}
            </Button>
          </CardAction>
        </CardHeader>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Cụ chờ thanh toán"
          value={summary?.pendingGroupsCount ?? 0}
          hint="Phiếu vật tư đang chờ gia đình đến trả"
          icon={Clock}
          tone={(summary?.pendingGroupsCount ?? 0) > 0 ? "warn" : "default"}
        />
        <StatCard
          label="Tổng tiền chờ thu"
          value={money(summary?.pendingTotalAmount ?? 0)}
          hint="Cần thu khi gia đình đón tại trung tâm"
          icon={Banknote}
          tone={(summary?.pendingTotalAmount ?? 0) > 0 ? "warn" : "default"}
        />
        <StatCard
          label="Đã hoàn thành"
          value={summary?.completedGroupsCount ?? 0}
          hint={`Trong ngày ${formatDateVN(date)}`}
          icon={CheckCircle2}
          tone="good"
        />
        <StatCard
          label="Đã thu tại quầy"
          value={money(summary?.completedTotalAmount ?? 0)}
          hint="Đã xác nhận hoàn thành"
          icon={Receipt}
          tone="good"
        />
      </div>

      <Card>
        <CardHeader className="gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Tabs value={queueTab} onValueChange={(v) => setQueueTab(v as "pending" | "completed")}>
              <TabsList>
                <TabsTrigger value="pending">
                  Chờ thanh toán ({pendingGroups.length})
                </TabsTrigger>
                <TabsTrigger value="completed">
                  Đã hoàn thành ({completedGroups.length})
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
                <Input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Tìm tên cụ, mã cụ, vật tư..."
                  className="w-56 pl-8"
                />
              </div>
              <Input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value || localToday())}
                className="w-40"
              />
              {date !== today && (
                <Button variant="outline" size="sm" onClick={() => setDate(today)}>
                  Hôm nay
                </Button>
              )}
            </div>
          </div>

          <label className="flex w-fit cursor-pointer items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={includePreviousUnpaid}
              onChange={(e) => setIncludePreviousUnpaid(e.target.checked)}
              className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
            Hiển thị kèm các phiếu chờ từ ngày trước chưa thanh toán
          </label>
        </CardHeader>

        <CardContent className="space-y-4">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Đang tải danh sách vật tư...
            </div>
          ) : displayedGroups.length === 0 ? (
            <div className="rounded-xl border border-dashed py-12 text-center text-sm text-muted-foreground">
              {queueTab === "pending"
                ? "Hiện không có phiếu vật tư nào đang chờ gia đình thanh toán."
                : "Chưa có phiếu vật tư nào được xác nhận hoàn thành trong ngày đã chọn."}
            </div>
          ) : (
            displayedGroups.map((group) => {
              const isPending = group.paymentStatus === "Pending";
              const isOverdueDay = isPending && group.usageDate < today;
              const methodText =
                group.paymentMethod === "Transfer"
                  ? PAYMENT_METHOD_LABEL.Transfer
                  : PAYMENT_METHOD_LABEL.Cash;

              return (
                <div
                  key={group.groupKey}
                  className={`overflow-hidden rounded-xl border bg-white shadow-xs ${
                    isPending ? "border-amber-200/90" : "border-emerald-200/80"
                  }`}
                >
                  <div
                    className={`flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 ${
                      isPending ? "bg-amber-50/50" : "bg-emerald-50/40"
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-bold text-slate-900">{group.elderlyName}</span>
                        <Badge variant="outline" className="font-mono text-xs">
                          {group.memberCode}
                        </Badge>
                        <Badge variant="secondary">{formatDateVN(group.usageDate)}</Badge>
                        {isOverdueDay && (
                          <Badge className="bg-amber-100 text-amber-800 border-amber-300">
                            Ngày trước chưa thanh toán
                          </Badge>
                        )}
                        {isPending ? (
                          <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800">
                            Chờ gia đình thanh toán
                          </Badge>
                        ) : (
                          <Badge className="bg-emerald-600 text-white">✓ Đã hoàn thành</Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {group.totalItemsCount} lượt dùng vật tư
                        {!isPending && group.settledAt
                          ? ` · Xác nhận lúc ${formatDateTimeVN(group.settledAt)}${
                              group.settledByName ? ` bởi ${group.settledByName}` : ""
                            } · ${methodText}`
                          : ""}
                        {!isPending && group.paymentNote ? ` · Ghi chú: ${group.paymentNote}` : ""}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <div className="text-right">
                        <p className="text-xs text-muted-foreground">Tổng cộng</p>
                        <p
                          className={`text-lg font-bold tabular-nums ${
                            isPending ? "text-amber-700" : "text-emerald-700"
                          }`}
                        >
                          {group.totalAmount > 0 ? money(group.totalAmount) : "0 đ (Miễn phí)"}
                        </p>
                      </div>
                      {isPending && (
                        <Button
                          onClick={() => openConfirmModal(group)}
                          className="bg-teal-600 text-white hover:bg-teal-700"
                        >
                          <CheckCircle2 /> Xác nhận đã thanh toán
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Vật tư</TableHead>
                          <TableHead>Nguồn sử dụng</TableHead>
                          <TableHead className="text-right">Số lượng</TableHead>
                          <TableHead className="text-right">Đơn giá</TableHead>
                          <TableHead className="text-right">Thành tiền</TableHead>
                          <TableHead>Người ghi / Giờ</TableHead>
                          <TableHead>Ghi chú</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {group.items.map((item) => (
                          <TableRow key={item.supplyTransactionId}>
                            <TableCell className="font-medium">{item.supplyName}</TableCell>
                            <TableCell>
                              {item.incidentId ? (
                                <Badge variant="outline" className="border-rose-200 bg-rose-50 text-rose-700">
                                  Sự cố #{item.incidentId}
                                  {item.incidentType ? ` · ${item.incidentType}` : ""}
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="border-teal-200 bg-teal-50 text-teal-700">
                                  Dùng chăm sóc
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {fmtQty(item.quantity)} {item.unit}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">{money(item.unitPrice)}</TableCell>
                            <TableCell className="text-right font-semibold tabular-nums">
                              {money(item.amount)}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {item.recordedByName} · {fmtTime(item.occurredAt)}
                            </TableCell>
                            <TableCell className="max-w-[220px] truncate text-xs text-muted-foreground" title={item.notes ?? ""}>
                              {item.notes || "—"}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* Dialog: Ghi nhận vật tư đã dùng trực tiếp cho người cao tuổi */}
      <Dialog open={recordOpen} onOpenChange={(o) => !o && setRecordOpen(false)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Package className="size-5 text-teal-600" /> Ghi nhận vật tư đã sử dụng
            </DialogTitle>
            <DialogDescription>
              Trừ tồn kho vật tư y tế ngay và đưa vào danh sách chờ gia đình thanh toán khi đón cụ tại trung tâm.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid gap-1.5">
              <Label>Người cao tuổi *</Label>
              <SearchableSelect
                options={elderlySelectOptions}
                value={selectedElderlyId}
                onValueChange={setSelectedElderlyId}
                placeholder="Chọn người cao tuổi..."
                searchPlaceholder="Gõ tên hoặc mã cụ (vd: LD-0001)..."
              />
            </div>

            <div className="grid gap-2 rounded-lg border bg-slate-50/70 p-3">
              <Label>Thêm vật tư đã dùng</Label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="flex-1">
                  <SearchableSelect
                    options={supplySelectOptions}
                    value={pickSupplyId}
                    onValueChange={setPickSupplyId}
                    placeholder="Tìm vật tư theo tên..."
                    searchPlaceholder="Gõ tên vật tư..."
                  />
                </div>
                <Input
                  type="number"
                  min="0.1"
                  step="0.5"
                  value={pickQty}
                  onChange={(e) => setPickQty(e.target.value)}
                  className="w-24 bg-white"
                  placeholder="SL"
                />
                <Button type="button" variant="outline" onClick={addStagedItem} className="bg-white">
                  <Plus /> Thêm
                </Button>
              </div>

              {stagedItems.length > 0 && (
                <div className="mt-2 overflow-hidden rounded-lg border bg-white">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Vật tư</TableHead>
                        <TableHead className="text-right">Số lượng</TableHead>
                        <TableHead className="text-right">Đơn giá</TableHead>
                        <TableHead className="text-right">Tạm tính</TableHead>
                        <TableHead className="w-10" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {stagedItems.map((item) => {
                        const s = supplyById(item.supplyId);
                        const lineTotal = (s?.unitPrice ?? 0) * item.quantity;
                        return (
                          <TableRow key={item.supplyId}>
                            <TableCell className="font-medium">{s?.supplyName ?? `#${item.supplyId}`}</TableCell>
                            <TableCell className="text-right tabular-nums">
                              {fmtQty(item.quantity)} {s?.unit ?? ""}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">{money(s?.unitPrice ?? 0)}</TableCell>
                            <TableCell className="text-right font-semibold tabular-nums">{money(lineTotal)}</TableCell>
                            <TableCell>
                              <button
                                type="button"
                                onClick={() => removeStagedItem(item.supplyId)}
                                className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                title="Xóa dòng"
                              >
                                <Trash2 className="size-4" />
                              </button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                      <TableRow className="bg-slate-50 font-semibold">
                        <TableCell colSpan={3} className="text-right">
                          Tổng dự kiến thu tại quầy
                        </TableCell>
                        <TableCell className="text-right text-teal-700">{money(stagedTotal)}</TableCell>
                        <TableCell />
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>

            <div className="grid gap-1.5">
              <Label>Lý do / Ghi chú sử dụng (không bắt buộc)</Label>
              <Textarea
                rows={2}
                value={usageNotes}
                onChange={(e) => setUsageNotes(e.target.value)}
                placeholder="Ví dụ: Thay băng vết xước buổi sáng, dùng tã thêm..."
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setRecordOpen(false)} disabled={savingUsage}>
              Hủy
            </Button>
            <Button onClick={submitDirectUsage} disabled={savingUsage}>
              {savingUsage && <Loader2 className="animate-spin" />} Lưu & đưa vào chờ thanh toán
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Xác nhận gia đình đã thanh toán tại trung tâm */}
      <Dialog open={!!confirmTarget} onOpenChange={(o) => !o && !confirming && setConfirmTarget(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Xác nhận hoàn thành thanh toán vật tư</DialogTitle>
            <DialogDescription>
              {confirmTarget
                ? `${confirmTarget.elderlyName} (${confirmTarget.memberCode}) · ${formatDateVN(confirmTarget.usageDate)}`
                : ""}
            </DialogDescription>
          </DialogHeader>

          {confirmTarget && (
            <div className="space-y-4">
              <div className="rounded-lg border bg-slate-50 p-3 text-sm space-y-2">
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  {confirmTarget.items.map((item) => (
                    <div key={item.supplyTransactionId} className="flex justify-between gap-2 text-xs">
                      <span>
                        {item.supplyName} × {fmtQty(item.quantity)} {item.unit}
                      </span>
                      <span className="font-medium tabular-nums">{money(item.amount)}</span>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between border-t pt-2 font-bold">
                  <span>Tổng tiền gia đình thanh toán</span>
                  <span className="text-lg text-teal-700">{money(confirmTarget.totalAmount)}</span>
                </div>
              </div>

              <div className="space-y-2">
                <Label>Hình thức thanh toán tại trung tâm</Label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("Cash")}
                    className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition ${
                      paymentMethod === "Cash"
                        ? "border-teal-600 bg-teal-50 text-teal-800"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <Banknote className="size-4" /> Tiền mặt
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("Transfer")}
                    className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition ${
                      paymentMethod === "Transfer"
                        ? "border-teal-600 bg-teal-50 text-teal-800"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <CreditCard className="size-4" /> Chuyển khoản
                  </button>
                </div>
              </div>

              <div className="grid gap-1.5">
                <Label>Ghi chú xác nhận (không bắt buộc)</Label>
                <Input
                  value={paymentNote}
                  onChange={(e) => setPaymentNote(e.target.value)}
                  placeholder="Ví dụ: Con gái cụ đã thanh toán đủ khi đón..."
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmTarget(null)} disabled={confirming}>
              Đóng
            </Button>
            <Button
              onClick={submitConfirmPayment}
              disabled={confirming}
              className="bg-teal-600 text-white hover:bg-teal-700"
            >
              {confirming && <Loader2 className="animate-spin" />} Xác nhận hoàn thành
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default SupplySettlementsView;
