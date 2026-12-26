import { useLiveRefresh } from "../../services/useLiveRefresh";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookOpenCheck,
  Eye,
  FileText,
  Info,
  Loader2,
  Package,
  Plus,
  RefreshCw,
  Search,
  Stethoscope,
  Trash2,
} from "lucide-react";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SearchableSelect } from "@/components/ui/searchable-select";
import type { SearchableSelectOption } from "@/components/ui/searchable-select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import incidentDefinitionService from "../../services/incidentDefinitionService";
import type { IncidentDefinition } from "../../services/incidentDefinitionService";
import incidentReportService, {
  INCIDENT_SEVERITY_LABEL,
  INCIDENT_STATUS_LABEL,
  MEDICAL_DECISION_LABEL,
} from "../../services/incidentReportService";
import type {
  ElderlyOption,
  IncidentReport,
  IncidentSeverity,
  IncidentStatus,
} from "../../services/incidentReportService";
import type { PagedResult } from "../../types/common";
import TablePagination from "../../components/TablePagination";
import IncidentDetailDialog from "./IncidentDetailDialog";
import IncidentDefinitionsPanel from "./IncidentDefinitionsPanel";
import { useAuth } from "../../context/AuthContext";
import EmergencyTransferSlipModal from "./EmergencyTransferSlipModal";
import { StatCard } from "../../components/StatCard";
import { formatDateTimeVN } from "../../lib/date";
import { useStaffPermissions } from "../../services/useStaffPermissions";

const PAGE_SIZE = 10;
const ALL = "all";
const CUSTOM_DEFINITION = "CUSTOM";

const errMsg = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

const statusItems = [
  { value: ALL, label: "Mọi trạng thái" },
  ...Object.entries(INCIDENT_STATUS_LABEL).map(([value, label]) => ({ value, label })),
];
const severityItems = Object.entries(INCIDENT_SEVERITY_LABEL).map(([value, label]) => ({ value, label }));
const severityFilterItems = [{ value: ALL, label: "Mọi mức độ" }, ...severityItems];
const decisionFilterItems = [
  { value: ALL, label: "Mọi quyết định" },
  { value: "PENDING", label: "Chờ Bác sĩ duyệt chuyển viện" },
  { value: "APPROVED", label: "Bác sĩ đã duyệt chuyển viện" },
  { value: "Monitor", label: MEDICAL_DECISION_LABEL.Monitor },
  { value: "FirstAid", label: MEDICAL_DECISION_LABEL.FirstAid },
  { value: "ConsultFamily", label: MEDICAL_DECISION_LABEL.ConsultFamily },
];
const supplyItems = [
  { value: ALL, label: "Vật tư: tất cả" },
  { value: "true", label: "Đã xác nhận vật tư" },
  { value: "false", label: "Chưa xác nhận vật tư" },
];

const SEVERITY_CLASS: Record<IncidentSeverity, string> = {
  Low: "bg-slate-100 text-slate-700",
  Medium: "bg-amber-100 text-amber-800",
  High: "bg-orange-100 text-orange-800",
  Critical: "bg-red-600 text-white",
};
const STATUS_VARIANT: Record<IncidentStatus, "destructive" | "secondary" | "outline"> = {
  Open: "destructive",
  InProgress: "secondary",
  Resolved: "outline",
};

/** ISO → giá trị cho <input type="datetime-local"> */
const toLocalInput = (iso?: string | null) => {
  const d = iso ? new Date(iso) : new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

interface EditForm {
  elderlyId: string | null;
  selectedDefinitionKey: string;
  incidentType: string;
  severity: IncidentSeverity;
  description: string;
  occurredAt: string;
  resolutionNotes: string;
}

export function IncidentReportsView() {
  const { user } = useAuth();
  // Nhân viên chỉ xem danh mục; thêm/sửa dành cho quản lý trung tâm và admin
  const canManageDefinitions = !!user?.roles?.some((r) => ["center", "centermanager", "admin"].includes(r.toLowerCase()));
  const [data, setData] = useState<PagedResult<IncidentReport> | null>(null);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [elderlyFilter, setElderlyFilter] = useState("");
  const [status, setStatus] = useState(ALL);
  const [severity, setSeverity] = useState(ALL);
  const [decisionFilter, setDecisionFilter] = useState(ALL);
  const [supply, setSupply] = useState(ALL);

  const [elderlyList, setElderlyList] = useState<ElderlyOption[]>([]);
  const [definitions, setDefinitions] = useState<IncidentDefinition[]>([]);

  // chi tiết / xử lý
  const [detail, setDetail] = useState<IncidentReport | null>(null);
  const [slipIncident, setSlipIncident] = useState<IncidentReport | null>(null);

  // tạo / sửa
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<EditForm | null>(null);
  const [saving, setSaving] = useState(false);

  const [toDelete, setToDelete] = useState<IncidentReport | null>(null);
  // Staff thường và Bác sĩ trưởng không được xóa; Quản lý (không có permissions) vẫn được
  const canDelete = useStaffPermissions()?.canDeleteIncident ?? true;

  const loadDefinitions = useCallback(async () => {
    try {
      const res = await incidentDefinitionService.list({ includeInactive: false });
      if (res.success && res.data) setDefinitions(res.data);
    } catch {
      /* bỏ qua nếu lỗi mạng tạm thời */
    }
  }, []);

  const loadElderlyOptions = useCallback(async () => {
    try {
      const res = await incidentReportService.getElderlyOptions();
      if (res.success && res.data) {
        setElderlyList(res.data);
      }
    } catch {
      setElderlyList([]);
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await incidentReportService.list({
        pageNumber: page,
        pageSize: PAGE_SIZE,
        search: search || undefined,
        elderlyId: elderlyFilter ? Number(elderlyFilter) : undefined,
        status: status === ALL ? undefined : status,
        severity: severity === ALL ? undefined : severity,
        medicalDecision: decisionFilter === ALL ? undefined : decisionFilter,
        isSupplyConfirmed: supply === ALL ? undefined : supply === "true",
      });
      if (res.success && res.data) setData(res.data);
      else toast.error(res.message || "Không tải được danh sách sự cố.");
    } catch (err) {
      toast.error(errMsg(err, "Không tải được danh sách sự cố."));
    } finally {
      setLoading(false);
    }
  }, [page, search, elderlyFilter, status, severity, decisionFilter, supply]);

  useEffect(() => {
    load();
  }, [load]);
  useLiveRefresh(["incidents"], load);

  useEffect(() => {
    loadDefinitions();
    loadElderlyOptions();
  }, [loadDefinitions, loadElderlyOptions]);

  // debounce ô tìm kiếm
  useEffect(() => {
    const t = window.setTimeout(() => {
      setPage(1);
      setSearch(searchInput.trim());
    }, 400);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const elderlySelectOptions = useMemo<SearchableSelectOption[]>(
    () =>
      elderlyList.map((e) => ({
        value: String(e.elderlyId),
        label: e.fullName,
        badge: e.memberCode,
        subLabel: [
          e.mobilityStatus === "Support" ? "Cần hỗ trợ" : "Bình thường",
          e.allergies ? `Dị ứng: ${e.allergies}` : null,
        ]
          .filter(Boolean)
          .join(" · "),
        keywords: `${e.memberCode} ${e.medicalHistory ?? ""} ${e.allergies ?? ""}`,
      })),
    [elderlyList]
  );

  const definitionSelectOptions = useMemo<SearchableSelectOption[]>(
    () => [
      ...definitions.map((d) => ({
        value: String(d.definitionId),
        label: d.name,
        badge: INCIDENT_SEVERITY_LABEL[d.defaultSeverity] ?? d.defaultSeverity,
        badgeClassName: SEVERITY_CLASS[d.defaultSeverity] ?? "",
        subLabel: `${d.category}${d.criteria ? ` · ${d.criteria}` : ""}`,
        keywords: `${d.code} ${d.category} ${d.criteria ?? ""}`,
      })),
      {
        value: CUSTOM_DEFINITION,
        label: "Sự cố khác (nhập thủ công)",
        badge: "Tùy chỉnh",
        subLabel: "Dùng khi tình huống chưa có trong danh mục sự cố chuẩn",
        keywords: "khac tuy chinh custom",
      },
    ],
    [definitions]
  );

  const activeDefinition = useMemo(() => {
    if (!form || form.selectedDefinitionKey === CUSTOM_DEFINITION || !form.selectedDefinitionKey) return null;
    const id = Number(form.selectedDefinitionKey);
    return definitions.find((d) => d.definitionId === id) ?? null;
  }, [form, definitions]);

  const onFilter = (setter: (v: string) => void) => (v: unknown) => {
    setter((v as string) ?? ALL);
    setPage(1);
  };

  const openDetail = (i: IncidentReport) => setDetail(i);

  const replaceRow = (updated: IncidentReport) => {
    setData((d) => d && { ...d, items: d.items.map((x) => (x.incidentId === updated.incidentId ? updated : x)) });
    setDetail((cur) => (cur && cur.incidentId === updated.incidentId ? updated : cur));
  };

  const toggleSupply = async (i: IncidentReport, value: boolean) => {
    try {
      const res = await incidentReportService.confirmSupply(i.incidentId, value);
      if (res.success && res.data) {
        replaceRow(res.data);
        toast.success(res.message || (value ? "Đã xác nhận vật tư." : "Đã bỏ xác nhận vật tư."));
      } else toast.error(res.message || "Không cập nhật được xác nhận vật tư.");
    } catch (err) {
      toast.error(errMsg(err, "Không cập nhật được xác nhận vật tư."));
    }
  };

  const openCreate = () => {
    const firstDef = definitions[0];
    setEditingId(null);
    setForm({
      elderlyId: elderlyList[0] ? String(elderlyList[0].elderlyId) : "",
      selectedDefinitionKey: firstDef ? String(firstDef.definitionId) : CUSTOM_DEFINITION,
      incidentType: firstDef ? firstDef.name : "",
      severity: firstDef ? firstDef.defaultSeverity : "Medium",
      description: "",
      occurredAt: toLocalInput(),
      resolutionNotes: "",
    });
    setFormOpen(true);
  };

  const openEdit = (i: IncidentReport) => {
    setDetail(null);
    setEditingId(i.incidentId);
    const matchedDef =
      (i.incidentDefinitionId && definitions.find((d) => d.definitionId === i.incidentDefinitionId)) ||
      definitions.find((d) => d.name === i.incidentType || d.code === i.incidentType);
    setForm({
      elderlyId: String(i.elderlyId),
      selectedDefinitionKey: matchedDef ? String(matchedDef.definitionId) : CUSTOM_DEFINITION,
      incidentType: i.incidentType,
      severity: i.severity,
      description: i.description,
      occurredAt: toLocalInput(i.occurredAt),
      resolutionNotes: i.resolutionNotes ?? "",
    });
    setFormOpen(true);
  };

  const handleDefinitionChange = (nextKey: string) => {
    if (!form) return;
    if (nextKey === CUSTOM_DEFINITION) {
      setForm({
        ...form,
        selectedDefinitionKey: CUSTOM_DEFINITION,
        incidentType: definitions.some((d) => d.name === form.incidentType) ? "" : form.incidentType,
      });
      return;
    }
    const def = definitions.find((d) => String(d.definitionId) === nextKey);
    if (!def) return;
    setForm({
      ...form,
      selectedDefinitionKey: nextKey,
      incidentType: def.name,
      severity: def.defaultSeverity,
    });
  };

  const submitForm = async (openDetailAfterCreate: boolean) => {
    if (!form) return;
    if (!editingId && !form.elderlyId) return toast.error("Vui lòng chọn người cao tuổi.");
    if (!form.incidentType.trim() || !form.description.trim()) return toast.error("Vui lòng chọn loại sự cố và nhập mô tả.");
    setSaving(true);
    try {
      const defId =
        form.selectedDefinitionKey && form.selectedDefinitionKey !== CUSTOM_DEFINITION
          ? Number(form.selectedDefinitionKey)
          : undefined;
      const common = {
        incidentDefinitionId: defId,
        incidentType: form.incidentType.trim(),
        severity: form.severity,
        description: form.description.trim(),
        occurredAt: form.occurredAt || undefined,
      };
      const res = editingId
        ? await incidentReportService.update(editingId, {
            ...common,
            resolutionNotes: form.resolutionNotes.trim() || undefined,
          })
        : await incidentReportService.create({ ...common, elderlyId: Number(form.elderlyId) });
      if (res.success) {
        toast.success(editingId ? "Đã cập nhật sự cố." : "Đã ghi nhận sự cố.");
        setFormOpen(false);
        if (!editingId && openDetailAfterCreate && res.data) {
          setDetail(res.data);
        }
        load();
      } else toast.error(res.message || "Không lưu được sự cố.");
    } catch (err) {
      toast.error(errMsg(err, "Không lưu được sự cố."));
    } finally {
      setSaving(false);
    }
  };

  const saveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitForm(!editingId);
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      const res = await incidentReportService.remove(toDelete.incidentId);
      if (res.success) {
        toast.success("Đã xóa sự cố.");
        if (data && data.items.length === 1 && page > 1) setPage(page - 1);
        else load();
      } else toast.error(res.message || "Không xóa được sự cố.");
    } catch (err) {
      toast.error(errMsg(err, "Không xóa được sự cố."));
    } finally {
      setToDelete(null);
    }
  };

  const openCount = useMemo(() => data?.items.filter((i) => i.status !== "Resolved").length ?? 0, [data]);

  const kpiStats = useMemo(() => {
    const items = data?.items ?? [];
    const totalItems = data?.totalItems ?? 0;
    const open = items.filter((i) => i.status !== "Resolved").length;
    const pendingDecision = items.filter(
      (i) => (i.medicalDecision === "TransferHospital" || !!i.hospitalName) && !i.decisionBy
    ).length;
    const totalCharge = items.reduce((sum, i) => sum + (i.supplyChargeAmount || 0), 0);
    return { totalItems, open, pendingDecision, totalCharge };
  }, [data]);

  return (
    <div className="space-y-4">
      <Tabs defaultValue="incidents" className="flex flex-col gap-4">
        <TabsList className="w-fit">
          <TabsTrigger value="incidents" className="gap-1.5 px-3">
            <AlertTriangle className="size-3.5" /> Báo cáo & Xử lý sự cố
          </TabsTrigger>
          <TabsTrigger value="definitions" className="gap-1.5 px-3">
            <BookOpenCheck className="size-3.5" /> Danh mục sự cố chuẩn ({definitions.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="incidents" className="space-y-4">
          {/* 4 Thẻ KPI Tóm tắt Sự cố & Quyết định Y tế */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Tổng số sự cố ghi nhận"
              value={kpiStats.totalItems}
              hint="Hồ sơ quản lý bán trú"
              icon={AlertTriangle}
              tone="default"
            />
            <StatCard
              label="Sự cố đang xử lý"
              value={kpiStats.open}
              hint={kpiStats.open > 0 ? "Cần theo dõi sát diễn biến" : "Không có ca tồn đọng"}
              icon={Activity}
              tone={kpiStats.open > 0 ? "warn" : "good"}
            />
            <StatCard
              label="Chờ Bác sĩ duyệt chuyển viện"
              value={kpiStats.pendingDecision}
              hint={kpiStats.pendingDecision > 0 ? "Cần Bác sĩ đồng ý duyệt" : "Không có ca chờ duyệt"}
              icon={Stethoscope}
              tone={kpiStats.pendingDecision > 0 ? "bad" : "good"}
            />
            <StatCard
              label="Phụ phí vật tư sơ cứu"
              value={`${kpiStats.totalCharge.toLocaleString("vi-VN")} đ`}
              hint="Khoản tính riêng theo hóa đơn"
              icon={Package}
              tone="default"
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle className="size-4 text-orange-600" /> Báo cáo sự cố & Phân luồng Y tế
              </CardTitle>
              <CardDescription>
                Ghi nhận sự cố theo danh mục chuẩn, theo dõi quyết định từ Bác sĩ / Y tế và xác nhận vật tư tiêu hao
                {data ? ` · ${openCount} chưa đóng trên trang này` : ""}.
              </CardDescription>
              <CardAction className="flex gap-2">
                <Button variant="outline" size="icon" title="Tải lại" onClick={load}>
                  <RefreshCw />
                </Button>
                <Button onClick={openCreate}>
                  <Plus /> Ghi nhận sự cố
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-56">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    className="pl-8"
                    placeholder="Tìm loại sự cố, mô tả, Bác sĩ..."
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                  />
                </div>

                <div className="w-full sm:w-64">
                  <SearchableSelect
                    options={elderlySelectOptions}
                    value={elderlyFilter}
                    onValueChange={(v) => {
                      setElderlyFilter(v);
                      setPage(1);
                    }}
                    placeholder="Lọc theo người cao tuổi"
                    searchPlaceholder="Tìm tên hoặc mã cụ (VD: Nguyễn, LD-0001)..."
                    allowClear
                    clearLabel="Tất cả người cao tuổi"
                  />
                </div>

                <Select items={statusItems} value={status} onValueChange={onFilter(setStatus)}>
                  <SelectTrigger className="w-36">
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

                <Select items={severityFilterItems} value={severity} onValueChange={onFilter(setSeverity)}>
                  <SelectTrigger className="w-36">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {severityFilterItems.map((it) => (
                      <SelectItem key={it.value} value={it.value}>
                        {it.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select items={decisionFilterItems} value={decisionFilter} onValueChange={onFilter(setDecisionFilter)}>
                  <SelectTrigger className="w-48">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {decisionFilterItems.map((it) => (
                      <SelectItem key={it.value} value={it.value}>
                        {it.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select items={supplyItems} value={supply} onValueChange={onFilter(setSupply)}>
                  <SelectTrigger className="w-44">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {supplyItems.map((it) => (
                      <SelectItem key={it.value} value={it.value}>
                        {it.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Thời điểm</TableHead>
                    <TableHead>Người cao tuổi</TableHead>
                    <TableHead>Loại sự cố</TableHead>
                    <TableHead>Mức độ</TableHead>
                    <TableHead>Chuyển viện / Xử lý</TableHead>
                    <TableHead>Trạng thái</TableHead>
                    <TableHead>Vật tư</TableHead>
                    <TableHead className="text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading && !data ? (
                    <TableRow>
                      <TableCell colSpan={8} className="py-8 text-center">
                        <Loader2 className="mx-auto size-4 animate-spin text-muted-foreground" />
                      </TableCell>
                    </TableRow>
                  ) : !data || data.items.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                        Không có sự cố nào phù hợp.
                      </TableCell>
                    </TableRow>
                  ) : (
                    data.items.map((i) => (
                      <TableRow key={i.incidentId} className={loading ? "opacity-60" : ""}>
                        <TableCell className="text-xs">{formatDateTimeVN(i.occurredAt)}</TableCell>
                        <TableCell className="font-medium">{i.elderlyName}</TableCell>
                        <TableCell className="max-w-52">
                          <div className="truncate font-medium" title={i.incidentType}>
                            {i.incidentType}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge className={SEVERITY_CLASS[i.severity] ?? ""}>
                            {INCIDENT_SEVERITY_LABEL[i.severity] ?? i.severity}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {(i.medicalDecision === "TransferHospital" || !!i.hospitalName) && !i.decisionBy ? (
                            <div className="space-y-0.5">
                              <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800">
                                Chờ Bác sĩ duyệt chuyển viện
                              </Badge>
                              {i.hospitalName && (
                                <p className="text-[11px] text-muted-foreground truncate max-w-44" title={i.hospitalName}>
                                  BV: {i.hospitalName}
                                </p>
                              )}
                            </div>
                          ) : i.medicalDecision === "TransferHospital" && i.decisionBy ? (
                            <div className="space-y-0.5">
                              <Badge variant="secondary" className="bg-teal-50 text-teal-800 border-teal-200">
                                Bác sĩ đã duyệt chuyển viện
                              </Badge>
                              {i.decisionByName && (
                                <p className="text-[11px] text-muted-foreground">
                                  {i.decisionByName}
                                </p>
                              )}
                            </div>
                          ) : i.medicalDecision ? (
                            <Badge variant="secondary">
                              {i.medicalDecisionLabel ?? MEDICAL_DECISION_LABEL[i.medicalDecision] ?? i.medicalDecision}
                            </Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground">Xử lý tại trung tâm</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant={STATUS_VARIANT[i.status] ?? "outline"}>
                            {INCIDENT_STATUS_LABEL[i.status] ?? i.status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Switch
                            checked={i.isSupplyConfirmed}
                            onCheckedChange={(v) => toggleSupply(i, v)}
                            aria-label="Xác nhận vật tư"
                          />
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex gap-1">
                            {i.hospitalName && (
                              <Button
                                variant="ghost"
                                size="icon"
                                title="In phiếu bàn giao chuyển viện"
                                onClick={() => setSlipIncident(i)}
                              >
                                <FileText className="size-4 text-sky-600" />
                              </Button>
                            )}
                            <Button variant="ghost" size="icon" title="Chi tiết, quyết định Y tế & vật tư" onClick={() => openDetail(i)}>
                              <Eye />
                            </Button>
                            {canDelete && (
                              <Button
                                variant="ghost"
                                size="icon"
                                title={i.isSupplyConfirmed ? "Đã xác nhận vật tư — không thể xóa" : "Xóa"}
                                disabled={i.isSupplyConfirmed}
                                onClick={() => setToDelete(i)}
                              >
                                <Trash2 className="text-destructive" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
              {data && (
                <TablePagination
                  page={data.pageNumber}
                  totalPages={data.totalPages}
                  totalItems={data.totalItems}
                  onPageChange={setPage}
                />
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="definitions">
          <IncidentDefinitionsPanel canManage={canManageDefinitions} onDefinitionsChanged={loadDefinitions} />
        </TabsContent>
      </Tabs>

      {/* Chi tiết: quyết định Bác sĩ / Y tế, xử lý, chuyển viện, vật tư (trừ kho + phí), ảnh */}
      <IncidentDetailDialog
        incident={detail}
        onClose={() => setDetail(null)}
        onChanged={replaceRow}
        onEdit={openEdit}
      />

      {/* Tạo / sửa */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editingId ? "Sửa thông tin sự cố" : "Ghi nhận sự cố theo danh mục chuẩn"}</DialogTitle>
          </DialogHeader>
          {form && (
            <form id="incident-form" onSubmit={saveForm} className="grid gap-3">
              {!editingId && (
                <div className="space-y-1.5">
                  <Label>Người cao tuổi *</Label>
                  <SearchableSelect
                    options={elderlySelectOptions}
                    value={form.elderlyId}
                    onValueChange={(v) => setForm({ ...form, elderlyId: v })}
                    placeholder="Chọn người cao tuổi..."
                    searchPlaceholder="Gõ tên, mã cụ (LD-0001) hoặc tiền sử..."
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <Label>Chọn sự cố theo danh mục chuẩn *</Label>
                <SearchableSelect
                  options={definitionSelectOptions}
                  value={form.selectedDefinitionKey}
                  onValueChange={handleDefinitionChange}
                  placeholder="Tìm theo tên sự cố, mã hoặc dấu hiệu..."
                  searchPlaceholder="Gõ tên sự cố, triệu chứng, mức độ..."
                />
              </div>

              {activeDefinition && (
                <div className="rounded-lg border border-teal-200 bg-teal-50/70 p-3 text-xs space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-teal-900">
                      <Info className="size-3.5" /> Hướng dẫn đối chiếu: {activeDefinition.category}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Badge className={SEVERITY_CLASS[activeDefinition.defaultSeverity] ?? ""}>
                        Mức độ chuẩn: {INCIDENT_SEVERITY_LABEL[activeDefinition.defaultSeverity]}
                      </Badge>
                      {activeDefinition.requiresDoctorDecision && (
                        <Badge variant="outline" className="border-teal-300 bg-white text-teal-800">
                          Cần Bác sĩ duyệt nếu chuyển viện
                        </Badge>
                      )}
                    </div>
                  </div>
                  {activeDefinition.criteria && (
                    <p className="text-slate-700">
                      <strong>Dấu hiệu nhận biết:</strong> {activeDefinition.criteria}
                    </p>
                  )}
                  {activeDefinition.firstAidGuide && (
                    <p className="text-slate-700">
                      <strong>Sơ cứu ban đầu:</strong> {activeDefinition.firstAidGuide}
                    </p>
                  )}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="inc-type">Tên sự cố hiển thị *</Label>
                  <Input
                    id="inc-type"
                    maxLength={100}
                    placeholder="Té ngã, sốt, khó thở..."
                    value={form.incidentType}
                    onChange={(e) => setForm({ ...form, incidentType: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Mức độ *</Label>
                  <Select
                    items={severityItems}
                    value={form.severity}
                    onValueChange={(v) => setForm({ ...form, severity: v as IncidentSeverity })}
                  >
                    <SelectTrigger className="w-full">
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

              <div className="space-y-1.5">
                <Label htmlFor="inc-at">Thời điểm xảy ra</Label>
                <Input
                  id="inc-at"
                  type="datetime-local"
                  value={form.occurredAt}
                  onChange={(e) => setForm({ ...form, occurredAt: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="inc-desc">Mô tả triệu chứng / hiện trường *</Label>
                <Textarea
                  id="inc-desc"
                  rows={3}
                  maxLength={2000}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>
              {editingId && (
                <div className="space-y-1.5">
                  <Label htmlFor="inc-res">Ghi chú xử lý</Label>
                  <Textarea
                    id="inc-res"
                    rows={2}
                    value={form.resolutionNotes}
                    onChange={(e) => setForm({ ...form, resolutionNotes: e.target.value })}
                  />
                </div>
              )}
            </form>
          )}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
              Hủy
            </Button>
            {!editingId && (
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => void submitForm(false)}
              >
                Chỉ lưu
              </Button>
            )}
            <Button type="submit" form="incident-form" disabled={saving}>
              {saving && <Loader2 className="animate-spin" />}
              {editingId ? "Lưu" : (
                <>
                  Lưu &amp; Xử lý ngay <ArrowRight className="size-4" />
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Xác nhận xóa */}
      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa sự cố này?</AlertDialogTitle>
            <AlertDialogDescription>
              {toDelete?.incidentType} — {toDelete?.elderlyName}. Thao tác này không thể hoàn tác.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={confirmDelete}>
              Xóa
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Modal In phiếu bàn giao chuyển viện khẩn cấp */}
      <EmergencyTransferSlipModal
        incident={slipIncident}
        open={!!slipIncident}
        onClose={() => setSlipIncident(null)}
      />
    </div>
  );
}

export default IncidentReportsView;
