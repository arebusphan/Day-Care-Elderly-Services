import { useEffect, useState } from "react";
import {
  Building2,
  Clock,
  Image as ImageIcon,
  Loader2,
  Receipt,
  ShieldAlert,
  X,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import familyCareLogService from "../../services/familyCareLogService";
import type { FamilyIncident } from "../../services/familyCareLogService";
import type { IncidentSupplyUsage } from "../../services/incidentReportService";
import { calculateTotalSupplyCharges } from "../../lib/incidentSupplyCalculations";
import { useLanguage } from "../../i18n/LanguageContext";
import { careLabels } from "../../i18n/careLabels";

interface Props {
  incident: FamilyIncident | null;
  open: boolean;
  onClose: () => void;
}

const severityLabelsEn: Record<string, string> = { Low: "Minor", Medium: "Moderate", High: "Severe", Critical: "Critical" };
const statusLabelsEn: Record<string, string> = { Open: "Newly recorded", InProgress: "Being handled", Resolved: "Resolved" };

const severityLabels: Record<string, string> = {
  Low: "Nhẹ",
  Medium: "Trung bình",
  High: "Nặng",
  Critical: "Nghiêm trọng",
};

const statusLabels: Record<string, string> = {
  Open: "Mới ghi nhận",
  InProgress: "Đang can thiệp xử lý",
  Resolved: "Đã xử lý xong",
};

export function FamilyIncidentDetailModal({ incident, open, onClose }: Props) {
  const { tr, lang, locale } = useLanguage();
  const L = careLabels(lang);
  const en = lang === "en";
  const money = (n: number) => `${(n || 0).toLocaleString(locale)} ${tr("đ", "VND")}`;
  const formatDateTimeVN = (iso: string) => new Date(iso).toLocaleString(locale, { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const [supplies, setSupplies] = useState<IncidentSupplyUsage[]>([]);
  const [reportDetail, setReportDetail] = useState<FamilyIncident | null>(null);
  const [loading, setLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [activePhoto, setActivePhoto] = useState<string | null>(null);

  useEffect(() => {
    if (!incident || !open) return;
    let cancelled = false;
    setLoading(true);
    setDetailError("");
    setActivePhoto(null);

    Promise.all([
      familyCareLogService.getIncidentSupplies(incident.incidentId),
      familyCareLogService.getIncident(incident.incidentId),
    ])
      .then(([supRows, repDetail]) => {
        if (cancelled) return;
        setSupplies(supRows ?? []);
        setReportDetail(repDetail ?? null);
      })
      .catch((err: any) => {
        if (cancelled) return;
        setSupplies([]);
        setReportDetail(null);
        setDetailError(err?.response?.data?.message || tr("Không tải được đầy đủ chi tiết sự cố và bảng kê vật tư.", "Could not load the full incident details and supply statement."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [incident, open]);

  if (!incident) return null;

  const detail = reportDetail ?? incident;
  const photos = detail.photoUrls ?? [];
  const totalSupplyAmount =
    supplies.length > 0
      ? calculateTotalSupplyCharges(supplies)
      : (detail.supplyChargeAmount ?? 0);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-rose-700">
              <ShieldAlert className="size-5" />
              <DialogTitle className="text-base sm:text-lg">
                {tr("Chi tiết sự cố y tế & Bảng kê phụ phí vật tư", "Medical incident details & supply surcharge statement")}
              </DialogTitle>
            </div>
            <Badge variant={incident.severity === "Critical" || incident.severity === "High" ? "destructive" : "secondary"}>
              {tr("Mức độ", "Severity")}: {(en ? severityLabelsEn : severityLabels)[incident.severity] ?? incident.severity}
            </Badge>
          </div>
          <DialogDescription>
            {tr(`Hồ sơ can thiệp và minh bạch chi phí vật tư sơ cứu cho người cao tuổi ${incident.elderlyName}.`, `Intervention record and first-aid supply cost transparency for ${incident.elderlyName}.`)}
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="py-12 text-center text-muted-foreground">
            <Loader2 className="mx-auto size-6 animate-spin text-rose-600" />
            <p className="mt-2 text-xs">{tr("Đang tải thông tin chi tiết...", "Loading details...")}</p>
          </div>
        ) : (
          <div className="space-y-4 text-xs sm:text-sm">
            {detailError && (
              <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {detailError}
              </div>
            )}
            {/* Tóm tắt sự việc */}
            <div className="rounded-lg border bg-rose-50/50 p-3.5 space-y-2 dark:bg-rose-950/20 dark:border-rose-900/50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-rose-950 dark:text-rose-200">
                  {en ? L.incidentType(incident.incidentType) : incident.incidentType}
                </span>
                <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-slate-700 shadow-2xs dark:bg-slate-900 dark:text-slate-200">
                  {(en ? statusLabelsEn : statusLabels)[incident.status] ?? incident.status}
                </span>
              </div>
              <p className="text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                {incident.description}
              </p>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-500 text-[11px] pt-1 border-t border-rose-100 dark:border-rose-900/40">
                <span>{tr("Xảy ra", "Occurred")}: {formatDateTimeVN(incident.occurredAt)}</span>
                <span>{tr("Báo lúc", "Reported at")}: {formatDateTimeVN(incident.reportedAt)}</span>
                {incident.reportedByName && <span>{tr("Ghi nhận bởi", "Recorded by")}: {incident.reportedByName}</span>}
              </div>
            </div>

            {/* Can thiệp sơ cứu & Quyết định Y tế */}
            <div className="rounded-lg border p-3.5 space-y-2">
              <h4 className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                <Clock className="size-4 text-sky-600" /> {tr("Biện pháp can thiệp sơ cấp cứu & Quyết định Y tế", "First-aid interventions & medical decision")}
              </h4>
              {(reportDetail?.medicalDecisionLabel || incident.medicalDecisionLabel) && (
                <div className="rounded-md border border-teal-200 bg-teal-50/70 p-2.5 text-xs space-y-0.5">
                  <div className="font-semibold text-teal-900">
                    {(reportDetail?.medicalDecision ?? incident.medicalDecision) === "TransferHospital"
                      ? (reportDetail?.decisionByName || incident.decisionByName)
                        ? tr(`Bác sĩ đã duyệt chuyển viện (${reportDetail?.decisionByName || incident.decisionByName})`, `Doctor approved hospital transfer (${reportDetail?.decisionByName || incident.decisionByName})`)
                        : tr("Đang chờ Bác sĩ duyệt chuyển viện", "Waiting for the doctor to approve hospital transfer")
                      : `${tr("Hướng xử lý", "Course of action")}: ${reportDetail?.medicalDecisionLabel || incident.medicalDecisionLabel}`}
                  </div>
                  {(reportDetail?.decisionNotes || incident.decisionNotes) && (
                    <div className="text-slate-700">{tr("Ghi chú / y lệnh", "Notes / doctor's orders")}: {reportDetail?.decisionNotes || incident.decisionNotes}</div>
                  )}
                </div>
              )}
              <p className="text-slate-700 dark:text-slate-300">
                {detail.handlingActions || tr("Đã sơ cứu, theo dõi chỉ số sinh tồn và chăm sóc tại chỗ.", "First aid given; vital signs monitored and care provided on site.")}
              </p>
              {detail.resolutionNotes && (
                <div className="rounded-md bg-slate-50 p-2.5 text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                  <span className="font-medium text-slate-800 dark:text-slate-200">{tr("Kết quả xử lý: ", "Outcome: ")}</span>
                  {detail.resolutionNotes}
                </div>
              )}
            </div>

            {/* Thông tin chuyển viện (nếu có) */}
            {detail.hospitalName && (
              <div className="rounded-lg border border-indigo-100 bg-indigo-50/60 p-3.5 space-y-2 dark:bg-indigo-950/20 dark:border-indigo-900/50">
                <h4 className="flex items-center gap-1.5 font-semibold text-indigo-950 dark:text-indigo-200">
                  <Building2 className="size-4 text-indigo-600" /> {tr("Điều chuyển cấp cứu bệnh viện", "Emergency hospital transfer")}
                </h4>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
                  <div>
                    <span className="text-slate-500">{tr("Bệnh viện tiếp nhận: ", "Receiving hospital: ")}</span>
                    <span className="font-semibold text-indigo-900 dark:text-indigo-300">{detail.hospitalName}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">{tr("Thời điểm chuyển: ", "Transfer time: ")}</span>
                    <span>
                      {detail.hospitalTransferAt
                        ? formatDateTimeVN(detail.hospitalTransferAt)
                        : tr("Đang điều chuyển", "Transferring")}
                    </span>
                  </div>
                  {detail.hospitalEscort && (
                    <div className="sm:col-span-2">
                      <span className="text-slate-500">{tr("Nhân viên hộ tống: ", "Escort: ")}</span>
                      <span className="font-medium">{detail.hospitalEscort}</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* BẢNG KÊ PHỤ PHÍ VẬT TƯ Y TẾ SƠ CỨU */}
            <div className="rounded-lg border p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-400">
                  <Receipt className="size-4" /> {tr("Bảng kê vật tư y tế đã sử dụng (Phụ phí tính riêng)", "Medical supplies used (charged separately)")}
                </h4>
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  {tr("Tổng", "Total")}: {money(totalSupplyAmount)}
                </span>
              </div>

              {supplies.length === 0 ? (
                <p className="text-xs text-muted-foreground italic">
                  {(detail.supplyChargeAmount ?? 0) > 0
                    ? tr(`Phụ phí vật tư sơ cứu ghi nhận: ${money(detail.supplyChargeAmount ?? 0)} (Liên hệ trung tâm để lấy phiếu chi tiết).`, `First-aid supply surcharge recorded: ${money(detail.supplyChargeAmount ?? 0)} (contact the center for the detailed receipt).`)
                    : tr("Không phát sinh phụ phí vật tư tiêu hao trong ca sự cố này.", "No consumable supply surcharge for this incident.")}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border text-left text-xs">
                    <thead className="border-b bg-slate-50 dark:bg-slate-900">
                      <tr>
                        <th className="p-2">{tr("Vật tư y tế", "Medical supply")}</th>
                        <th className="p-2 text-right">{tr("Số lượng", "Quantity")}</th>
                        <th className="p-2">{tr("Đơn vị", "Unit")}</th>
                        <th className="p-2 text-right">{tr("Đơn giá", "Unit price")}</th>
                        <th className="p-2 text-right">{tr("Thành tiền", "Amount")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {supplies.map((s) => (
                        <tr key={s.supplyTransactionId}>
                          <td className="p-2 font-medium">{s.supplyName}</td>
                          <td className="p-2 text-right tabular-nums">{s.quantity}</td>
                          <td className="p-2">{s.unit}</td>
                          <td className="p-2 text-right tabular-nums text-slate-500">{money(s.unitPrice)}</td>
                          <td className="p-2 text-right tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                            {money(s.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="border-t bg-slate-50/50 font-semibold dark:bg-slate-900/50">
                      <tr>
                        <td colSpan={4} className="p-2 text-right">
                          {tr("Tổng cộng chi phí vật tư:", "Total supply cost:")}
                        </td>
                        <td className="p-2 text-right text-emerald-700 dark:text-emerald-400">
                          {money(totalSupplyAmount)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}

              <p className="text-[11px] text-muted-foreground leading-normal">
                {tr("* Lưu ý: Các loại vật tư sơ cấp cứu (băng gạc vô trùng, thuốc sát khuẩn, nẹp cố định...) được tính riêng theo thực tế sử dụng để đảm bảo tính minh bạch và chất lượng chăm sóc tốt nhất cho người cao tuổi.", "* Note: First-aid supplies (sterile gauze, antiseptic, splints...) are charged separately based on actual use, to keep costs transparent and care quality high.")}
              </p>
            </div>

            {/* Thư viện ảnh hiện trường sự cố */}
            {photos.length > 0 && (
              <div className="rounded-lg border p-3.5 space-y-2">
                <h4 className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                  <ImageIcon className="size-4 text-purple-600" /> {tr("Ảnh hiện trường & tổn thương", "Scene & injury photos")} ({photos.length})
                </h4>
                <div className="flex flex-wrap gap-2 pt-1">
                  {photos.map((url, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setActivePhoto(url)}
                      className="group relative size-16 overflow-hidden rounded-md border hover:ring-2 hover:ring-sky-500 focus:outline-hidden"
                    >
                      <img src={url} alt={`${tr("Ảnh sự cố", "Incident photo")} ${idx + 1}`} className="h-full w-full object-cover transition group-hover:scale-105" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Xem ảnh phóng to */}
            {activePhoto && (
              <div className="relative rounded-lg border bg-black p-2">
                <button
                  type="button"
                  onClick={() => setActivePhoto(null)}
                  className="absolute top-3 right-3 rounded-full bg-slate-800/80 p-1 text-white hover:bg-slate-700"
                >
                  <X className="size-4" />
                </button>
                <img src={activePhoto} alt={tr("Ảnh phóng to", "Enlarged photo")} className="mx-auto max-h-72 rounded object-contain" />
              </div>
            )}
          </div>
        )}

        <DialogFooter className="mt-2 border-t pt-2">
          <Button variant="outline" onClick={onClose}>
            {tr("Đóng", "Close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default FamilyIncidentDetailModal;
