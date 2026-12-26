import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { BookOpenCheck, Camera, CheckCircle2, Loader2, Package, Plus, Printer, Stethoscope, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SearchableSelect } from "@/components/ui/searchable-select";
import type { SearchableSelectOption } from "@/components/ui/searchable-select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "../../context/AuthContext";
import incidentReportService, {
  INCIDENT_SEVERITY_LABEL,
  INCIDENT_STATUS_LABEL,
  MEDICAL_DECISION_LABEL,
} from "../../services/incidentReportService";
import type {
  IncidentReport,
  IncidentSeverity,
  IncidentStatus,
  IncidentSupplyUsage,
  MedicalDecision,
  MedicalStaffOption,
  SupplyOption,
} from "../../services/incidentReportService";
import {
  calculateItemAmount,
  calculateTotalSupplyCharges,
  evaluateExpiryRisk,
  validateStockDeduction,
} from "../../lib/incidentSupplyCalculations";
import { formatDateTimeVN } from "../../lib/date";
import EmergencyTransferSlipModal from "./EmergencyTransferSlipModal";

interface Props {
  incident: IncidentReport | null;
  onClose: () => void;
  /** Gọi khi sự cố thay đổi để danh sách cập nhật */
  onChanged: (updated: IncidentReport) => void;
  onEdit?: (incident: IncidentReport) => void;
  defaultTab?: "handling" | "supplies" | "photos";
  /** Chỉ xem: khóa mọi ô nhập và ẩn các nút ghi dữ liệu */
  readOnly?: boolean;
}

const errMsg = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;
const money = (n: number) => `${n.toLocaleString("vi-VN")} đ`;
const toLocalInput = (iso?: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

const statusItems = Object.entries(INCIDENT_STATUS_LABEL).map(([value, label]) => ({ value, label }));
const severityItems = Object.entries(INCIDENT_SEVERITY_LABEL).map(([value, label]) => ({ value, label }));
const decisionOptions = Object.entries(MEDICAL_DECISION_LABEL) as [MedicalDecision, string][];

/** Chi tiết sự cố: xử lý & chọn Bác sĩ duyệt chuyển viện, vật tư đã dùng + phí riêng, ảnh */
export function IncidentDetailDialog({ incident, onClose, onChanged, onEdit, defaultTab = "handling", readOnly = false }: Props) {
  const { user } = useAuth();

  const [status, setStatus] = useState<IncidentStatus>("Open");
  const [resolution, setResolution] = useState("");
  const [actions, setActions] = useState("");
  const [handledBy, setHandledBy] = useState("");
  const [hospital, setHospital] = useState("");
  const [hospitalAt, setHospitalAt] = useState("");
  const [escort, setEscort] = useState("");
  const [saving, setSaving] = useState(false);

  // Quyết định Y tế / Bác sĩ
  const [medicalStaff, setMedicalStaff] = useState<MedicalStaffOption[]>([]);
  const [decisionBy, setDecisionBy] = useState("");
  const [medicalDecision, setMedicalDecision] = useState<MedicalDecision>("Monitor");
  const [decisionNotes, setDecisionNotes] = useState("");
  const [decisionSeverity, setDecisionSeverity] = useState<IncidentSeverity>("Medium");
  const [savingDecision, setSavingDecision] = useState(false);

  // Vật tư tiêu hao
  const [usage, setUsage] = useState<IncidentSupplyUsage[]>([]);
  const [supplyOptions, setSupplyOptions] = useState<SupplyOption[]>([]);
  const [pending, setPending] = useState<{ supplyId: number; quantity: number }[]>([]);
  const [pickSupply, setPickSupply] = useState<string>("");
  const [pickQty, setPickQty] = useState("1");
  const [recording, setRecording] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [slipOpen, setSlipOpen] = useState(false);

  useEffect(() => {
    if (!incident) return;
    setStatus(incident.status);
    setResolution(incident.resolutionNotes ?? "");
    setActions(incident.handlingActions ?? "");
    setHandledBy(incident.handledBy ? String(incident.handledBy) : "");
    setHospital(incident.hospitalName ?? "");
    setHospitalAt(toLocalInput(incident.hospitalTransferAt));
    setEscort(incident.hospitalEscort ?? "");
    setMedicalDecision(incident.medicalDecision ?? (incident.severity === "Critical" ? "TransferHospital" : "FirstAid"));
    setDecisionNotes(incident.decisionNotes ?? "");
    setDecisionSeverity(incident.severity);
    setDecisionBy(incident.decisionBy ? String(incident.decisionBy) : "");
    setPending([]);
    setPickSupply("");
    setPickQty("1");

    incidentReportService
      .getSupplies(incident.incidentId)
      .then((r) => setUsage(r.data ?? []))
      .catch(() => setUsage([]));

    incidentReportService
      .getSupplyOptions()
      .then((r) => setSupplyOptions(r.data ?? []))
      .catch(() => setSupplyOptions([]));

    incidentReportService
      .getMedicalStaff()
      .then((r) => {
        const list = r.data ?? [];
        setMedicalStaff(list);
        if (!incident.decisionBy) {
          const selfMatch = list.find((m) => m.userId === user?.userId && m.isMedicalDecisionMaker);
          const firstDoc = list.find((m) => m.isDoctor) ?? list.find((m) => m.isMedicalDecisionMaker);
          if (selfMatch) setDecisionBy(String(selfMatch.userId));
          else if (firstDoc) setDecisionBy(String(firstDoc.userId));
        }
      })
      .catch(() => setMedicalStaff([]));
  }, [incident, user?.userId]);

  const supplySearchOptions = useMemo<SearchableSelectOption[]>(
    () =>
      supplyOptions.map((s) => {
        const expiry = evaluateExpiryRisk(s.expiryDate);
        const outOfStock = s.quantityInStock <= 0;
        const badge = !expiry.isSafeToUse
          ? "Hết hạn · Không dùng"
          : expiry.status === "Critical" || expiry.status === "Warning"
            ? `Còn ${s.quantityInStock} ${s.unit} · HSD ${expiry.daysRemaining}n`
            : `Còn ${s.quantityInStock} ${s.unit}`;
        const badgeClassName = !expiry.isSafeToUse || outOfStock
          ? "bg-rose-50 text-rose-700"
          : expiry.status === "Critical"
            ? "bg-orange-100 text-orange-800"
            : expiry.status === "Warning"
              ? "bg-amber-50 text-amber-800"
              : "bg-emerald-50 text-emerald-700";
        const expiryStr = s.expiryDate ? `HSD ${new Date(`${s.expiryDate.slice(0, 10)}T00:00:00`).toLocaleDateString("vi-VN")}` : null;
        return {
          value: String(s.supplyId),
          label: s.supplyName,
          badge,
          badgeClassName,
          subLabel: [
            `Đơn giá: ${money(s.unitPrice)} / ${s.unit}`,
            expiryStr,
            !expiry.isSafeToUse ? "Đã quá hạn" : null,
          ]
            .filter(Boolean)
            .join(" · "),
          keywords: `${s.unit} ${s.expiryDate ?? ""}`,
          disabled: outOfStock || !expiry.isSafeToUse,
        };
      }),
    [supplyOptions]
  );

  const decisionStaffOptions = useMemo<SearchableSelectOption[]>(() => {
    const doctors = medicalStaff.filter((m) => m.isDoctor);
    const source = doctors;
    return source.map((m) => ({
      value: String(m.userId),
      label: m.fullName,
      badge: m.roleLabel,
      badgeClassName: m.isDoctor ? "bg-teal-100 text-teal-800" : "bg-sky-50 text-sky-800",
      subLabel: [m.qualification, m.email].filter(Boolean).join(" · "),
      keywords: `${m.email} ${m.position} ${m.qualification ?? ""}`,
    }));
  }, [medicalStaff]);

  const handlerStaffOptions = useMemo<SearchableSelectOption[]>(
    () =>
      medicalStaff.map((m) => ({
        value: String(m.userId),
        label: m.fullName,
        badge: m.roleLabel,
        badgeClassName: m.isDoctor ? "bg-teal-100 text-teal-800" : "bg-slate-100 text-slate-700",
        subLabel: m.email,
        keywords: `${m.email} ${m.position}`,
      })),
    [medicalStaff]
  );

  const supplyById = (id: number) => supplyOptions.find((s) => s.supplyId === id);
  const pendingCharge = calculateTotalSupplyCharges(
    pending.map((p) => ({
      supplyId: p.supplyId,
      quantity: p.quantity,
      unitPrice: supplyById(p.supplyId)?.unitPrice ?? 0,
    }))
  );

  if (!incident) return null;

  const isResolved = status === "Resolved" && incident.status === "Resolved";
  const showTransferFields =
    medicalDecision === "TransferHospital" ||
    incident.medicalDecision === "TransferHospital" ||
    Boolean(hospital.trim() || escort.trim() || hospitalAt);

  const buildDecisionPayload = (decision: MedicalDecision, approverId?: number) => ({
    medicalDecision: decision,
    decisionBy: approverId,
    decisionNotes: decisionNotes.trim() || undefined,
    severity: decisionSeverity !== incident.severity ? decisionSeverity : undefined,
    handlingActions: actions.trim() || undefined,
    hospitalName: hospital.trim() || undefined,
    hospitalEscort: escort.trim() || undefined,
    hospitalTransferAt: hospitalAt || undefined,
  });

  const saveDecision = async () => {
    if (medicalDecision === "TransferHospital" && !decisionBy) {
      return toast.error("Vui lòng chọn Bác sĩ trưởng duyệt chuyển viện.");
    }
    setSavingDecision(true);
    try {
      const approverId =
        medicalDecision === "TransferHospital"
          ? Number(decisionBy)
          : user?.userId;
      const res = await incidentReportService.recordMedicalDecision(
        incident.incidentId,
        buildDecisionPayload(medicalDecision, approverId)
      );
      if (!res.success || !res.data) throw new Error(res.message);
      setStatus(res.data.status);
      onChanged(res.data);
      toast.success(res.message || "Đã lưu quyết định xử lý.");
    } catch (err) {
      toast.error(errMsg(err, (err as Error)?.message || "Không lưu được quyết định."));
    } finally {
      setSavingDecision(false);
    }
  };

  const persistHandling = async (targetStatus?: IncidentStatus) => {
    const nextStatus: IncidentStatus =
      targetStatus ?? (incident.status === "Open" && status === "Open" ? "InProgress" : status);
    const requiresDoctor =
      medicalDecision === "TransferHospital" ||
      incident.medicalDecision === "TransferHospital" ||
      Boolean(hospital.trim());

    if (nextStatus === "Resolved" && requiresDoctor && !incident.decisionBy && !decisionBy) {
      return toast.error("Vui lòng chọn Bác sĩ duyệt chuyển viện trước khi hoàn tất sự cố.");
    }

    setSaving(true);
    try {
      let current = incident;

      if (nextStatus === "Resolved" && medicalDecision === "TransferHospital" && !incident.decisionBy && decisionBy) {
        const decRes = await incidentReportService.recordMedicalDecision(
          incident.incidentId,
          buildDecisionPayload("TransferHospital", Number(decisionBy))
        );
        if (!decRes.success || !decRes.data) throw new Error(decRes.message);
        current = decRes.data;
      }

      const detailRes = await incidentReportService.update(incident.incidentId, {
        incidentType: current.incidentType,
        severity: current.severity,
        incidentDefinitionId: current.incidentDefinitionId ?? undefined,
        description: current.description,
        handledBy: handledBy ? Number(handledBy) : undefined,
        handlingActions: actions,
        hospitalName: hospital,
        hospitalEscort: escort,
        hospitalTransferAt: hospitalAt || undefined,
      });
      if (!detailRes.success || !detailRes.data) throw new Error(detailRes.message);
      current = detailRes.data;

      if (nextStatus !== current.status || resolution.trim() !== (current.resolutionNotes ?? "").trim()) {
        const st = await incidentReportService.updateStatus(incident.incidentId, nextStatus, resolution.trim() || undefined);
        if (!st.success || !st.data) throw new Error(st.message);
        current = {
          ...detailRes.data,
          ...st.data,
          status: st.data.status,
          resolutionNotes: st.data.resolutionNotes,
          resolvedAt: st.data.resolvedAt,
        };
      }

      setStatus(current.status);
      onChanged(current);
      toast.success(nextStatus === "Resolved" ? "Đã hoàn tất xử lý sự cố." : "Đã lưu thông tin xử lý sự cố.");
    } catch (err) {
      toast.error(errMsg(err, (err as Error)?.message || "Không lưu được thông tin xử lý."));
    } finally {
      setSaving(false);
    }
  };

  const saveHandling = () => persistHandling();
  const resolveIncident = () => persistHandling("Resolved");

  const addPending = () => {
    const qty = Number(pickQty);
    if (!pickSupply || !(qty > 0)) return toast.error("Chọn vật tư và nhập số lượng > 0.");
    const id = Number(pickSupply);
    const targetSupply = supplyOptions.find((s) => s.supplyId === id);
    if (!targetSupply) return toast.error("Không tìm thấy thông tin vật tư.");

    const expiryCheck = evaluateExpiryRisk(targetSupply.expiryDate);
    if (!expiryCheck.isSafeToUse) {
      return toast.error(expiryCheck.warningMessage || `Vật tư "${targetSupply.supplyName}" đã hết hạn sử dụng.`);
    }

    const existingQty = pending.find((p) => p.supplyId === id)?.quantity ?? 0;
    const totalDesired = existingQty + qty;
    const stockCheck = validateStockDeduction(totalDesired, targetSupply.quantityInStock, targetSupply.minimumStock ?? 0);
    if (!stockCheck.isValid) {
      return toast.error(stockCheck.error || `Không đủ tồn kho cho "${targetSupply.supplyName}".`);
    }

    if (expiryCheck.warningMessage) {
      toast.warning(expiryCheck.warningMessage);
    } else if (stockCheck.isLowStockWarning) {
      toast.warning(`Lưu ý: Sau khi xuất, "${targetSupply.supplyName}" chỉ còn ${stockCheck.remainingStock} ${targetSupply.unit} (dưới hoặc chạm mức tối thiểu).`);
    }

    setPending((prev) => {
      const found = prev.find((p) => p.supplyId === id);
      return found ? prev.map((p) => (p.supplyId === id ? { ...p, quantity: p.quantity + qty } : p)) : [...prev, { supplyId: id, quantity: qty }];
    });
    setPickQty("1");
  };

  const recordSupplies = async () => {
    if (pending.length === 0) return;
    setRecording(true);
    try {
      const res = await incidentReportService.recordSupplies(incident.incidentId, pending);
      if (!res.success) throw new Error(res.message);
      setUsage(res.data ?? []);
      setPending([]);
      const refreshed = await incidentReportService.get(incident.incidentId);
      let latest = refreshed.data;
      if (latest && latest.status === "Open") {
        const st = await incidentReportService.updateStatus(incident.incidentId, "InProgress");
        if (st.success && st.data) latest = st.data;
      }
      if (latest) {
        setStatus(latest.status);
        onChanged(latest);
      }
      const sup = await incidentReportService.getSupplyOptions();
      setSupplyOptions(sup.data ?? []);
      toast.success("Đã ghi vật tư và trừ kho. Gia đình đã được thông báo.");
    } catch (err) {
      toast.error(errMsg(err, (err as Error)?.message || "Không ghi được vật tư."));
    } finally {
      setRecording(false);
    }
  };

  const uploadPhotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const res = await incidentReportService.uploadPhotos(incident.incidentId, Array.from(files));
      if (!res.success) throw new Error(res.message);
      onChanged({ ...incident, photoUrls: res.data ?? incident.photoUrls });
      toast.success("Đã tải ảnh.");
    } catch (err) {
      toast.error(errMsg(err, (err as Error)?.message || "Không tải được ảnh."));
    } finally {
      setUploading(false);
    }
  };

  return (
    <Dialog open={!!incident} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{incident.incidentType}</DialogTitle>
          <DialogDescription>
            {incident.elderlyName} · {formatDateTimeVN(incident.occurredAt)} · báo bởi {incident.reportedByName}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-1.5">
          <Badge variant="outline">{INCIDENT_SEVERITY_LABEL[incident.severity] ?? incident.severity}</Badge>
          <Badge variant={incident.status === "Resolved" ? "outline" : "destructive"}>
            {INCIDENT_STATUS_LABEL[incident.status] ?? incident.status}
          </Badge>
          {incident.definitionCategory && <Badge variant="secondary">{incident.definitionCategory}</Badge>}
          {(incident.medicalDecision === "TransferHospital" || !!incident.hospitalName) && !incident.decisionBy ? (
            <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800">
              Chờ Bác sĩ duyệt chuyển viện
            </Badge>
          ) : incident.medicalDecision === "TransferHospital" && incident.decisionBy ? (
            <Badge className="bg-teal-600 text-white">
              Bác sĩ đã duyệt chuyển viện{incident.decisionByName ? ` · ${incident.decisionByName}` : ""}
            </Badge>
          ) : incident.medicalDecision ? (
            <Badge variant="secondary">
              {incident.medicalDecisionLabel ?? MEDICAL_DECISION_LABEL[incident.medicalDecision]}
            </Badge>
          ) : null}
          {incident.handledByName && <Badge variant="secondary">Xử lý: {incident.handledByName}</Badge>}
          {incident.supplyChargeAmount > 0 && <Badge variant="secondary">Phí vật tư: {money(incident.supplyChargeAmount)}</Badge>}
        </div>
        <p className="text-sm whitespace-pre-line">{incident.description}</p>

        {(incident.definitionCriteria || incident.firstAidGuide) && (
          <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 text-xs space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-slate-800">
              <BookOpenCheck className="size-3.5 text-teal-600" /> Tiêu chuẩn & Hướng dẫn xử trí ban đầu
            </div>
            {incident.definitionCriteria && (
              <p className="text-slate-600">
                <strong>Dấu hiệu chuẩn:</strong> {incident.definitionCriteria}
              </p>
            )}
            {incident.firstAidGuide && (
              <p className="text-slate-600">
                <strong>Xử trí ban đầu:</strong> {incident.firstAidGuide}
              </p>
            )}
          </div>
        )}

        <Tabs key={`${incident.incidentId}-${defaultTab}`} defaultValue={defaultTab} className="flex flex-col gap-3">
          <TabsList className="w-fit">
            <TabsTrigger value="handling">Quyết định Y tế & Xử lý</TabsTrigger>
            <TabsTrigger value="supplies">Vật tư ({usage.length})</TabsTrigger>
            <TabsTrigger value="photos">Ảnh ({incident.photoUrls?.length ?? 0})</TabsTrigger>
          </TabsList>

          <TabsContent value="handling" className="grid gap-3 pt-2">
            <fieldset disabled={readOnly} className="contents">
            {/* KHỐI QUYẾT ĐỊNH CHUYỂN VIỆN (BÁC SĨ DUYỆT) */}
            <div className="rounded-lg border border-teal-200 bg-teal-50/50 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="flex items-center gap-1.5 text-sm font-semibold text-teal-900">
                  <Stethoscope className="size-4 text-teal-600" /> Hướng xử lý & Duyệt chuyển viện (Bác sĩ)
                </h4>
                {incident.medicalDecision === "TransferHospital" && incident.decisionBy && incident.decisionByName ? (
                  <span className="text-[11px] font-medium text-teal-800">
                    Bác sĩ đã duyệt lúc {incident.decisionAt ? formatDateTimeVN(incident.decisionAt) : ""} bởi{" "}
                    <strong>{incident.decisionByName}</strong>
                  </span>
                ) : (incident.medicalDecision === "TransferHospital" || !!incident.hospitalName) && !incident.decisionBy ? (
                  <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                    Đang chờ Bác sĩ đồng ý duyệt chuyển viện
                  </span>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label>Hướng xử lý *</Label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {decisionOptions.map(([key, label]) => {
                    const active = medicalDecision === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setMedicalDecision(key)}
                        className={`rounded-lg border px-3 py-2 text-left text-xs font-medium transition ${
                          active
                            ? key === "TransferHospital"
                              ? "border-rose-500 bg-rose-50 text-rose-900 ring-1 ring-rose-500"
                              : "border-teal-600 bg-teal-600 text-white"
                            : "bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {medicalDecision === "TransferHospital" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Bác sĩ duyệt chuyển viện *</Label>
                    <SearchableSelect
                      options={decisionStaffOptions}
                      value={decisionBy}
                      onValueChange={setDecisionBy}
                      placeholder="Chọn Bác sĩ duyệt chuyển viện..."
                      searchPlaceholder="Tìm tên Bác sĩ..."
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Đánh giá lại mức độ</Label>
                    <Select
                      items={severityItems}
                      value={decisionSeverity}
                      onValueChange={(v) => setDecisionSeverity(v as IncidentSeverity)}
                    >
                      <SelectTrigger className="w-full bg-white">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {severityItems.map((it) => (
                          <SelectItem key={it.value} value={it.value}>
                            {it.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="inc-decision-notes">
                  {medicalDecision === "TransferHospital" ? "Lý do / Y lệnh chuyển viện" : "Ghi chú hướng xử lý"}
                </Label>
                <Textarea
                  id="inc-decision-notes"
                  rows={2}
                  placeholder={
                    medicalDecision === "TransferHospital"
                      ? "Ghi rõ tình trạng cần chuyển viện hoặc y lệnh của Bác sĩ..."
                      : "Ghi chú theo dõi / phối hợp gia đình..."
                  }
                  value={decisionNotes}
                  onChange={(e) => setDecisionNotes(e.target.value)}
                  className="bg-white"
                />
              </div>

              <div className={`flex justify-end gap-2 ${readOnly ? "hidden" : ""}`}>
                <Button
                  type="button"
                  size="sm"
                  variant={medicalDecision === "TransferHospital" ? "destructive" : "default"}
                  onClick={saveDecision}
                  disabled={savingDecision}
                >
                  {savingDecision && <Loader2 className="animate-spin" />}
                  {medicalDecision === "TransferHospital"
                    ? "Xác nhận chuyển viện (Bác sĩ duyệt)"
                    : "Lưu hướng xử lý"}
                </Button>
              </div>
            </div>

            {/* PHÂN CÔNG & DIỄN BIẾN XỬ LÝ */}
            <div className="rounded-lg border border-border bg-card p-3.5 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Nhân viên trực tiếp xử lý</Label>
                  <SearchableSelect
                    options={handlerStaffOptions}
                    value={handledBy}
                    onValueChange={setHandledBy}
                    placeholder="Chọn nhân viên xử lý..."
                    searchPlaceholder="Tìm tên hoặc chức vụ nhân viên..."
                    allowClear
                    clearLabel="Chưa phân công"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Trạng thái hồ sơ</Label>
                  <Select items={statusItems} value={status} onValueChange={(v) => setStatus(v as IncidentStatus)}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {statusItems.map((it) => (
                        <SelectItem key={it.value} value={it.value}>
                          {it.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {showTransferFields && (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="inc-hospital">Chuyển viện tới</Label>
                      <Input id="inc-hospital" placeholder="Tên bệnh viện tiếp nhận" value={hospital} onChange={(e) => setHospital(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="inc-hospital-at">Thời điểm chuyển viện</Label>
                      <Input id="inc-hospital-at" type="datetime-local" value={hospitalAt} onChange={(e) => setHospitalAt(e.target.value)} />
                    </div>
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="inc-escort">Nhân viên đi cùng</Label>
                      <Input id="inc-escort" placeholder="Họ tên & chức vụ nhân viên áp tải..." value={escort} onChange={(e) => setEscort(e.target.value)} />
                    </div>
                  </>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="inc-actions">Các bước đã xử lý / sơ cứu</Label>
                <Textarea
                  id="inc-actions"
                  rows={2}
                  placeholder="Ghi lại các bước sơ cứu hoặc theo dõi đã thực hiện..."
                  value={actions}
                  onChange={(e) => setActions(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="inc-resolution">Kết quả xử lý</Label>
                <Textarea
                  id="inc-resolution"
                  rows={2}
                  placeholder="Tình trạng của người cao tuổi sau xử lý hoặc kết quả bàn giao..."
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value)}
                />
              </div>
            </div>
            </fieldset>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                {showTransferFields && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setSlipOpen(true)}
                    className="gap-1.5 text-sky-700 hover:text-sky-800 dark:text-sky-400"
                  >
                    <Printer className="size-4" /> In phiếu chuyển viện
                  </Button>
                )}
                {!readOnly && onEdit && (
                  <Button type="button" variant="outline" size="sm" onClick={() => onEdit(incident)}>
                    Sửa thông tin chung
                  </Button>
                )}
              </div>
              <div className={`flex flex-wrap items-center gap-2 ${readOnly ? "hidden" : ""}`}>
                <Button
                  type="button"
                  variant={isResolved ? "default" : "outline"}
                  onClick={saveHandling}
                  disabled={saving}
                >
                  {saving && <Loader2 className="animate-spin" />}
                  Lưu cập nhật
                </Button>
                {!isResolved && (
                  <Button
                    type="button"
                    className="bg-emerald-600 text-white hover:bg-emerald-700"
                    onClick={resolveIncident}
                    disabled={saving}
                  >
                    {saving ? <Loader2 className="animate-spin" /> : <CheckCircle2 className="size-4" />}
                    Hoàn tất sự cố
                  </Button>
                )}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="supplies" className="space-y-3 pt-2">
            {usage.length > 0 ? (
              <ul className="divide-y rounded-lg border text-sm">
                {usage.map((u) => (
                  <li key={u.supplyTransactionId} className="flex items-center justify-between px-3 py-2">
                    <span>
                      {u.supplyName} × {u.quantity} {u.unit}
                      <span className="block text-xs text-muted-foreground">
                        {formatDateTimeVN(u.occurredAt)} · {u.recordedByName}
                      </span>
                    </span>
                    <span className="tabular-nums">{money(u.amount)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted-foreground">Chưa ghi vật tư nào cho sự cố này.</p>
            )}
            {!readOnly && <>
            <Separator />
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-60 flex-1 space-y-1.5">
                <Label>Vật tư y tế ({supplyOptions.length} mặt hàng)</Label>
                <SearchableSelect
                  options={supplySearchOptions}
                  value={pickSupply}
                  onValueChange={setPickSupply}
                  placeholder="Tìm & chọn vật tư y tế..."
                  searchPlaceholder="Gõ tên vật tư hoặc đơn vị tính..."
                />
              </div>
              <div className="w-24 space-y-1.5">
                <Label htmlFor="sup-qty-pick">Số lượng</Label>
                <Input id="sup-qty-pick" type="number" min={0} step="any" value={pickQty} onChange={(e) => setPickQty(e.target.value)} />
              </div>
              <Button variant="outline" onClick={addPending}>
                <Plus /> Thêm
              </Button>
            </div>
            {pending.length > 0 && (
              <div className="space-y-2 rounded-lg border bg-muted/40 p-3">
                {pending.map((p) => {
                  const s = supplyById(p.supplyId);
                  return (
                    <div key={p.supplyId} className="flex items-center justify-between text-sm">
                      <span>
                        <Package className="mr-1 inline size-3.5" />
                        {s?.supplyName} × {p.quantity} {s?.unit}
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="tabular-nums">{money(calculateItemAmount(p.quantity, s?.unitPrice ?? 0))}</span>
                        <Button variant="ghost" size="icon-xs" onClick={() => setPending((prev) => prev.filter((x) => x.supplyId !== p.supplyId))}>
                          <Trash2 />
                        </Button>
                      </span>
                    </div>
                  );
                })}
                <div className="flex items-center justify-between border-t pt-2 text-sm font-medium">
                  <span>Phí tính riêng cho gia đình</span>
                  <span className="tabular-nums">{money(pendingCharge)}</span>
                </div>
                <div className="flex justify-end">
                  <Button onClick={recordSupplies} disabled={recording}>
                    {recording && <Loader2 className="animate-spin" />}
                    Ghi vật tư & trừ kho
                  </Button>
                </div>
              </div>
            )}
            </>}
          </TabsContent>

          <TabsContent value="photos" className="space-y-3 pt-2">
            {(incident.photoUrls ?? []).length === 0 ? (
              <p className="text-xs text-muted-foreground">Chưa có ảnh.</p>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {incident.photoUrls.map((url) => (
                  <a key={url} href={url} target="_blank" rel="noreferrer">
                    <img src={url} alt="Ảnh sự cố" className="aspect-square w-full rounded-lg border object-cover" />
                  </a>
                ))}
              </div>
            )}
            {!readOnly && <Label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm font-normal">
              {uploading ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
              Tải ảnh lên (jpg, png, webp ≤ 5MB)
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => uploadPhotos(e.target.files)} />
            </Label>}
          </TabsContent>
        </Tabs>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Đóng
          </Button>
        </DialogFooter>

        {/* Modal Phiếu bàn giao y tế khi chuyển viện */}
        <EmergencyTransferSlipModal
          incident={incident}
          open={slipOpen}
          onClose={() => setSlipOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

export default IncidentDetailDialog;
