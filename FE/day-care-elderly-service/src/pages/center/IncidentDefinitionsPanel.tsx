import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { BookOpenCheck, Loader2, Pencil, Plus, RefreshCw, Search, Stethoscope } from "lucide-react";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { normalizeVietnameseSearch } from "../../lib/search";
import incidentDefinitionService from "../../services/incidentDefinitionService";
import type { IncidentDefinition, SaveIncidentDefinitionDto } from "../../services/incidentDefinitionService";
import { INCIDENT_SEVERITY_LABEL } from "../../services/incidentReportService";
import type { IncidentSeverity } from "../../services/incidentReportService";

interface Props {
  canManage: boolean;
  onDefinitionsChanged?: () => void;
}

const SEVERITY_BADGE: Record<IncidentSeverity, string> = {
  Low: "bg-slate-100 text-slate-700",
  Medium: "bg-amber-100 text-amber-800",
  High: "bg-orange-100 text-orange-800",
  Critical: "bg-red-600 text-white",
};

const CATEGORY_PRESETS = [
  "Tim mạch & Hô hấp",
  "Thần kinh & Ý thức",
  "Chấn thương & Té ngã",
  "Tiêu hóa & Chuyển hóa",
  "Chỉ số sinh tồn",
  "An ninh & Sinh hoạt",
];

const EMPTY_FORM: SaveIncidentDefinitionDto = {
  code: "",
  name: "",
  category: CATEGORY_PRESETS[0],
  defaultSeverity: "Medium",
  criteria: "",
  firstAidGuide: "",
  requiresDoctorDecision: true,
  displayOrder: 0,
};

const errMsg = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

export function IncidentDefinitionsPanel({ canManage, onDefinitionsChanged }: Props) {
  const [items, setItems] = useState<IncidentDefinition[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [showInactive, setShowInactive] = useState(false);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<IncidentDefinition | null>(null);
  const [form, setForm] = useState<SaveIncidentDefinitionDto>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await incidentDefinitionService.list({ includeInactive: true });
      if (res.success && res.data) {
        setItems(res.data);
      } else {
        toast.error(res.message || "Không tải được danh mục sự cố chuẩn.");
      }
    } catch (err) {
      toast.error(errMsg(err, "Không tải được danh mục sự cố chuẩn."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const categories = useMemo(() => {
    const set = new Set<string>(CATEGORY_PRESETS);
    items.forEach((d) => {
      if (d.category) set.add(d.category);
    });
    return Array.from(set);
  }, [items]);

  const filtered = useMemo(() => {
    const q = normalizeVietnameseSearch(search);
    return items.filter((d) => {
      if (!showInactive && !d.isActive) return false;
      if (severityFilter !== "all" && d.defaultSeverity !== severityFilter) return false;
      if (categoryFilter !== "all" && d.category !== categoryFilter) return false;
      if (!q) return true;
      const hay = normalizeVietnameseSearch(`${d.code} ${d.name} ${d.category} ${d.criteria ?? ""} ${d.firstAidGuide ?? ""}`);
      return hay.includes(q);
    });
  }, [items, search, severityFilter, categoryFilter, showInactive]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, displayOrder: items.length + 1 });
    setDialogOpen(true);
  };

  const openEdit = (d: IncidentDefinition) => {
    setEditing(d);
    setForm({
      code: d.code,
      name: d.name,
      category: d.category,
      defaultSeverity: d.defaultSeverity,
      criteria: d.criteria ?? "",
      firstAidGuide: d.firstAidGuide ?? "",
      requiresDoctorDecision: d.requiresDoctorDecision,
      displayOrder: d.displayOrder,
    });
    setDialogOpen(true);
  };

  const saveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.code.trim() || !form.name.trim() || !form.category.trim()) {
      return toast.error("Vui lòng nhập đầy đủ mã, tên và nhóm phân loại.");
    }
    setSaving(true);
    try {
      const payload: SaveIncidentDefinitionDto = {
        ...form,
        code: form.code.trim().toUpperCase().replace(/\s+/g, "_"),
        name: form.name.trim(),
        category: form.category.trim(),
        criteria: form.criteria?.trim() || undefined,
        firstAidGuide: form.firstAidGuide?.trim() || undefined,
      };
      const res = editing
        ? await incidentDefinitionService.update(editing.definitionId, payload)
        : await incidentDefinitionService.create(payload);

      if (res.success) {
        toast.success(editing ? "Đã cập nhật định nghĩa sự cố." : "Đã thêm loại sự cố chuẩn mới.");
        setDialogOpen(false);
        await load();
        onDefinitionsChanged?.();
      } else {
        toast.error(res.message || "Không lưu được danh mục sự cố.");
      }
    } catch (err) {
      toast.error(errMsg(err, "Không lưu được danh mục sự cố."));
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (d: IncidentDefinition) => {
    try {
      const res = await incidentDefinitionService.toggleStatus(d.definitionId);
      if (res.success && res.data) {
        toast.success(res.message);
        setItems((prev) => prev.map((x) => (x.definitionId === d.definitionId ? res.data! : x)));
        onDefinitionsChanged?.();
      } else {
        toast.error(res.message || "Không cập nhật được trạng thái.");
      }
    } catch (err) {
      toast.error(errMsg(err, "Không cập nhật được trạng thái."));
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <BookOpenCheck className="size-4 text-teal-600" /> Danh mục sự cố & Tiêu chuẩn phân loại mức độ
        </CardTitle>
        <CardDescription>
          Danh sách sự cố chuẩn giúp điều dưỡng và hộ lý đối chiếu dấu hiệu để đánh dấu đúng mức độ và kích hoạt Bác sĩ / Nhân viên Y tế kịp thời.
        </CardDescription>
        <CardAction className="flex gap-2">
          <Button variant="outline" size="icon" title="Tải lại" onClick={load}>
            <RefreshCw />
          </Button>
          {canManage && (
            <Button onClick={openCreate}>
              <Plus /> Thêm sự cố chuẩn
            </Button>
          )}
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-8"
              placeholder="Tìm mã, tên sự cố, dấu hiệu..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <Select
            items={[
              { value: "all", label: "Mọi mức độ" },
              ...Object.entries(INCIDENT_SEVERITY_LABEL).map(([value, label]) => ({ value, label })),
            ]}
            value={severityFilter}
            onValueChange={(v) => setSeverityFilter((v as string) || "all")}>
            <SelectTrigger className="w-44">
              <SelectValue placeholder="Mọi mức độ" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Mọi mức độ</SelectItem>
              {Object.entries(INCIDENT_SEVERITY_LABEL).map(([k, label]) => (
                <SelectItem key={k} value={k}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            items={[{ value: "all", label: "Mọi nhóm phân loại" }, ...categories.map((cat) => ({ value: cat, label: cat }))]}
            value={categoryFilter}
            onValueChange={(v) => setCategoryFilter((v as string) || "all")}>
            <SelectTrigger className="w-52">
              <SelectValue placeholder="Mọi nhóm phân loại" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Mọi nhóm phân loại</SelectItem>
              {categories.map((cat) => (
                <SelectItem key={cat} value={cat}>
                  {cat}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <label className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
            <Switch checked={showInactive} onCheckedChange={setShowInactive} />
            Hiện mục đã ẩn
          </label>
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Sự cố chuẩn</TableHead>
              <TableHead>Mức độ chuẩn</TableHead>
              <TableHead>Dấu hiệu nhận biết</TableHead>
              <TableHead>Xử trí ban đầu</TableHead>
              <TableHead>Lưu ý Y tế</TableHead>
              {canManage && <TableHead className="text-right">Thao tác</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={canManage ? 6 : 5} className="py-8 text-center">
                  <Loader2 className="mx-auto size-4 animate-spin text-muted-foreground" />
                </TableCell>
              </TableRow>
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={canManage ? 6 : 5} className="py-8 text-center text-muted-foreground">
                  Không có định nghĩa sự cố nào phù hợp.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((d) => (
                <TableRow key={d.definitionId} className={!d.isActive ? "opacity-55" : ""}>
                  <TableCell className="max-w-56 align-top">
                    <div className="font-medium text-foreground">{d.name}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-700">{d.code}</span>
                      <span>· {d.category}</span>
                    </div>
                  </TableCell>
                  <TableCell className="align-top">
                    <Badge className={SEVERITY_BADGE[d.defaultSeverity] ?? ""}>
                      {INCIDENT_SEVERITY_LABEL[d.defaultSeverity] ?? d.defaultSeverity}
                    </Badge>
                  </TableCell>
                  <TableCell className="max-w-xs whitespace-normal align-top text-xs text-muted-foreground">
                    {d.criteria || "—"}
                  </TableCell>
                  <TableCell className="max-w-xs whitespace-normal align-top text-xs text-muted-foreground">
                    {d.firstAidGuide || "—"}
                  </TableCell>
                  <TableCell className="align-top">
                    {d.requiresDoctorDecision ? (
                      <Badge variant="secondary" className="gap-1 bg-teal-50 text-teal-800 border-teal-200">
                        <Stethoscope className="size-3" /> Có thể cần chuyển viện
                      </Badge>
                    ) : (
                      <span className="text-xs text-muted-foreground">Theo dõi thường quy</span>
                    )}
                  </TableCell>
                  {canManage && (
                    <TableCell className="text-right align-top">
                      <div className="inline-flex items-center gap-2">
                        <Switch
                          checked={d.isActive}
                          onCheckedChange={() => handleToggle(d)}
                          aria-label="Áp dụng loại sự cố"
                        />
                        <Button variant="ghost" size="icon" title="Chỉnh sửa" onClick={() => openEdit(d)}>
                          <Pencil className="size-4" />
                        </Button>
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Cập nhật định nghĩa sự cố" : "Thêm định nghĩa sự cố chuẩn"}</DialogTitle>
          </DialogHeader>
          <form id="inc-def-form" onSubmit={saveForm} className="grid gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="def-code">Mã sự cố *</Label>
                <Input
                  id="def-code"
                  placeholder="VD: HYPOTENSION_DIZZY"
                  maxLength={50}
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Mức độ chuẩn mặc định *</Label>
                <Select
                  value={form.defaultSeverity}
                  onValueChange={(v) => setForm({ ...form, defaultSeverity: (v as IncidentSeverity) || "Medium" })}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(INCIDENT_SEVERITY_LABEL).map(([k, label]) => (
                      <SelectItem key={k} value={k}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="def-name">Tên loại sự cố *</Label>
                <Input
                  id="def-name"
                  placeholder="VD: Tăng huyết áp cấp"
                  maxLength={150}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="def-cat">Nhóm phân loại *</Label>
                <Input
                  id="def-cat"
                  list="def-category-presets"
                  maxLength={80}
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                />
                <datalist id="def-category-presets">
                  {categories.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="def-criteria">Dấu hiệu nhận biết để nhân viên đánh dấu</Label>
              <Textarea
                id="def-criteria"
                rows={2}
                maxLength={1000}
                placeholder="Mô tả triệu chứng, ngưỡng sinh hiệu để phân loại chính xác..."
                value={form.criteria ?? ""}
                onChange={(e) => setForm({ ...form, criteria: e.target.value })}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="def-guide">Hướng dẫn xử trí ban đầu</Label>
              <Textarea
                id="def-guide"
                rows={2}
                maxLength={1000}
                placeholder="Bước sơ cứu trước khi có quyết định của Bác sĩ..."
                value={form.firstAidGuide ?? ""}
                onChange={(e) => setForm({ ...form, firstAidGuide: e.target.value })}
              />
            </div>

            <label className="flex items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-xs">
              <Switch
                checked={form.requiresDoctorDecision}
                onCheckedChange={(v) => setForm({ ...form, requiresDoctorDecision: v })}
              />
              <span>Trường hợp nặng có thể cần Bác sĩ duyệt chuyển viện</span>
            </label>
          </form>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" form="inc-def-form" disabled={saving}>
              {saving && <Loader2 className="animate-spin" />}
              Lưu danh mục
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

export default IncidentDefinitionsPanel;
