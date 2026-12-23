import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ImagePlus, Loader2, Pencil, Pill, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import careLogService from "../../services/careLogService";
import type { StaffElderlyToday } from "../../services/careLogService";
import medicationService from "../../services/medicationService";
import type { MedicationPlan } from "../../services/medicationService";
import { formatDateVN } from "../../lib/date";
import { useStaffPermissions } from "../../services/useStaffPermissions";

const errMsg = (err: unknown, fallback: string) =>
  (err as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

interface PlanForm {
  medicationName: string;
  dosage: string;
  instructions: string;
  scheduleTimes: string[];
}

const emptyForm = (): PlanForm => ({
  medicationName: "",
  dosage: "",
  instructions: "",
  scheduleTimes: ["08:00"],
});

export function MedicationPlanView() {
  const canManage = useStaffPermissions()?.canManageMedicationPlans ?? false;
  const [elderly, setElderly] = useState<StaffElderlyToday[]>([]);
  const [elderlyId, setElderlyId] = useState<string | null>(null);
  const [plans, setPlans] = useState<MedicationPlan[]>([]);
  const [loading, setLoading] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<MedicationPlan | null>(null);
  const [form, setForm] = useState<PlanForm>(emptyForm);
  const [timesChanged, setTimesChanged] = useState(false);
  const [saving, setSaving] = useState(false);

  /** File chọn khi tạo mới — upload sau khi có planId */
  const [pendingImage, setPendingImage] = useState<File | null>(null);
  const [pendingPreview, setPendingPreview] = useState<string | null>(null);
  const [imageBusy, setImageBusy] = useState(false);

  useEffect(() => {
    careLogService
      .getTodayElderly()
      .then((list) => {
        setElderly(list);
        if (list.length > 0) setElderlyId(String(list[0].elderlyId));
      })
      .catch((err) => toast.error(errMsg(err, "Không tải được danh sách người cao tuổi.")));
  }, []);

  const loadPlans = useCallback(async () => {
    if (!elderlyId) return;
    setLoading(true);
    try {
      const res = await medicationService.getPlans(Number(elderlyId));
      if (res.success && res.data) setPlans(res.data);
      else toast.error(res.message || "Không tải được kế hoạch thuốc.");
    } catch (err) {
      toast.error(errMsg(err, "Không tải được kế hoạch thuốc."));
    } finally {
      setLoading(false);
    }
  }, [elderlyId]);

  useEffect(() => {
    setPlans([]);
    loadPlans();
  }, [loadPlans]);

  useEffect(() => {
    return () => {
      if (pendingPreview) URL.revokeObjectURL(pendingPreview);
    };
  }, [pendingPreview]);

  const elderlyItems = useMemo(
    () => elderly.map((e) => ({ value: String(e.elderlyId), label: e.fullName })),
    [elderly],
  );

  const clearPendingImage = () => {
    if (pendingPreview) URL.revokeObjectURL(pendingPreview);
    setPendingImage(null);
    setPendingPreview(null);
  };

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm());
    setTimesChanged(false);
    clearPendingImage();
    setFormOpen(true);
  };

  const openEdit = (p: MedicationPlan) => {
    setEditing(p);
    setForm({
      medicationName: p.medicationName,
      dosage: p.dosage,
      instructions: p.instructions ?? "",
      scheduleTimes: p.scheduleTimes.length ? [...p.scheduleTimes] : ["08:00"],
    });
    setTimesChanged(false);
    clearPendingImage();
    setFormOpen(true);
  };

  const setTime = (i: number, v: string) => {
    setTimesChanged(true);
    setForm((f) => ({ ...f, scheduleTimes: f.scheduleTimes.map((t, idx) => (idx === i ? v : t)) }));
  };
  const addTime = () => {
    setTimesChanged(true);
    setForm((f) => ({ ...f, scheduleTimes: [...f.scheduleTimes, "12:00"] }));
  };
  const removeTime = (i: number) => {
    setTimesChanged(true);
    setForm((f) => ({ ...f, scheduleTimes: f.scheduleTimes.filter((_, idx) => idx !== i) }));
  };

  const onPickImage = (file: File | undefined) => {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) {
      toast.error("Chỉ nhận ảnh jpg, png, webp.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Ảnh tối đa 5MB.");
      return;
    }
    if (pendingPreview) URL.revokeObjectURL(pendingPreview);
    setPendingImage(file);
    setPendingPreview(URL.createObjectURL(file));
  };

  const uploadImageForPlan = async (planId: number, file: File) => {
    const res = await medicationService.uploadImage(planId, file);
    if (!res.success) throw new Error(res.message || "Không tải được ảnh.");
    return res.data;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!elderlyId) return;
    const times = [...new Set(form.scheduleTimes.filter(Boolean))].sort();
    if (!form.medicationName.trim() || !form.dosage.trim()) return toast.error("Nhập tên thuốc và liều dùng.");
    if (times.length === 0) return toast.error("Cần ít nhất một giờ uống.");

    const base = {
      medicationName: form.medicationName.trim(),
      dosage: form.dosage.trim(),
      instructions: form.instructions.trim() || undefined,
    };
    setSaving(true);
    try {
      let planId = editing?.medicationPlanId;
      const res = editing
        ? await medicationService.updatePlan(editing.medicationPlanId, {
            ...base,
            scheduleTimes: timesChanged ? times : undefined,
          })
        : await medicationService.createPlan(Number(elderlyId), {
            ...base,
            scheduleTimes: times,
          });

      if (!res.success || !res.data) {
        toast.error(res.message || "Không lưu được kế hoạch.");
        return;
      }

      planId = res.data.medicationPlanId;

      if (pendingImage && planId) {
        try {
          await uploadImageForPlan(planId, pendingImage);
        } catch (err) {
          toast.error(errMsg(err, "Đã lưu kế hoạch nhưng tải ảnh thất bại."));
          setFormOpen(false);
          clearPendingImage();
          loadPlans();
          return;
        }
      }

      toast.success(editing ? "Đã cập nhật kế hoạch thuốc." : "Đã tạo kế hoạch thuốc cho hôm nay.");
      setFormOpen(false);
      clearPendingImage();
      loadPlans();
    } catch (err) {
      toast.error(errMsg(err, "Không lưu được kế hoạch."));
    } finally {
      setSaving(false);
    }
  };

  const handleReplaceImage = async (file: File | undefined) => {
    if (!editing || !file) return;
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) {
      toast.error("Chỉ nhận ảnh jpg, png, webp.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Ảnh tối đa 5MB.");
      return;
    }
    setImageBusy(true);
    try {
      const updated = await uploadImageForPlan(editing.medicationPlanId, file);
      if (updated) setEditing(updated);
      toast.success("Đã cập nhật ảnh thuốc.");
      loadPlans();
    } catch (err) {
      toast.error(errMsg(err, "Không tải được ảnh."));
    } finally {
      setImageBusy(false);
    }
  };

  const handleDeleteImage = async () => {
    if (!editing?.imageUrl) return;
    if (!window.confirm("Xoá ảnh thuốc này?")) return;
    setImageBusy(true);
    try {
      const res = await medicationService.deleteImage(editing.medicationPlanId);
      if (!res.success || !res.data) {
        toast.error(res.message || "Không xoá được ảnh.");
        return;
      }
      setEditing(res.data);
      toast.success("Đã xoá ảnh.");
      loadPlans();
    } catch (err) {
      toast.error(errMsg(err, "Không xoá được ảnh."));
    } finally {
      setImageBusy(false);
    }
  };

  const previewSrc = pendingPreview || editing?.imageUrl || null;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Pill className="size-4 text-emerald-600" /> Kế hoạch dùng thuốc
          </CardTitle>
          <CardDescription>
            {canManage
              ? "Tạo liều thuốc cho hôm nay (tên, liều, giờ uống, ảnh tùy chọn). Kế hoạch cũ của NCT vẫn hiện trong danh sách."
              : "Danh sách kế hoạch thuốc (chỉ xem). Bác sĩ trưởng là người lập và sửa."}
          </CardDescription>
          <CardAction className="flex items-center gap-2">
            <Select items={elderlyItems} value={elderlyId} onValueChange={(v) => setElderlyId(v as string | null)}>
              <SelectTrigger className="w-56">
                <SelectValue placeholder="Chọn người cao tuổi" />
              </SelectTrigger>
              <SelectContent>
                {elderlyItems.map((it) => (
                  <SelectItem key={it.value} value={it.value}>
                    {it.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" size="icon" title="Tải lại" onClick={loadPlans} disabled={!elderlyId}>
              <RefreshCw />
            </Button>
            {canManage && (
              <Button onClick={openCreate} disabled={!elderlyId}>
                <Plus /> Thêm kế hoạch
              </Button>
            )}
          </CardAction>
        </CardHeader>
        <CardContent>
          {elderly.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Hôm nay chưa có người cao tuổi nào được phân công cho bạn.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-14">Ảnh</TableHead>
                  <TableHead>Thuốc</TableHead>
                  <TableHead>Liều dùng</TableHead>
                  <TableHead>Giờ uống</TableHead>
                  <TableHead>Ngày</TableHead>
                  <TableHead className="text-center">Liều chờ</TableHead>
                  <TableHead className="text-right">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                      <Loader2 className="mx-auto size-4 animate-spin" />
                    </TableCell>
                  </TableRow>
                ) : plans.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                      Chưa có kế hoạch thuốc nào.
                    </TableCell>
                  </TableRow>
                ) : (
                  plans.map((p) => (
                    <TableRow key={p.medicationPlanId}>
                      <TableCell>
                        {p.imageUrl ? (
                          <img
                            src={p.imageUrl}
                            alt={p.medicationName}
                            className="size-10 rounded-md object-cover border"
                          />
                        ) : (
                          <div className="size-10 rounded-md border bg-slate-50 text-[10px] text-slate-400 flex items-center justify-center">
                            —
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="max-w-56 whitespace-normal">
                        <p className="font-medium">{p.medicationName}</p>
                        {p.instructions && <p className="text-xs text-muted-foreground">{p.instructions}</p>}
                      </TableCell>
                      <TableCell>{p.dosage}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {p.scheduleTimes.map((t) => (
                            <Badge key={t} variant="outline">
                              {t}
                            </Badge>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap">{formatDateVN(p.startDate)}</TableCell>
                      <TableCell className="text-center">{p.pendingDoseCount}</TableCell>
                      <TableCell className="text-right">
                        {canManage && (
                          <Button variant="ghost" size="icon" title="Sửa" onClick={() => openEdit(p)}>
                            <Pencil />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);
          if (!open) clearPendingImage();
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Sửa kế hoạch thuốc" : "Thêm kế hoạch thuốc"}</DialogTitle>
            <DialogDescription>
              {elderly.find((e) => String(e.elderlyId) === elderlyId)?.fullName}
              {" · "}Liều cho hôm nay
            </DialogDescription>
          </DialogHeader>
          <form id="med-plan-form" onSubmit={handleSave} className="grid gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="med-name">Tên thuốc *</Label>
                <Input
                  id="med-name"
                  value={form.medicationName}
                  onChange={(e) => setForm({ ...form, medicationName: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="med-dosage">Liều dùng *</Label>
                <Input
                  id="med-dosage"
                  placeholder="1 viên 500mg"
                  value={form.dosage}
                  onChange={(e) => setForm({ ...form, dosage: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="med-instr">Hướng dẫn</Label>
              <Textarea
                id="med-instr"
                rows={2}
                placeholder="Uống sau ăn..."
                value={form.instructions}
                onChange={(e) => setForm({ ...form, instructions: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Giờ uống *</Label>
              <div className="flex flex-wrap items-center gap-2">
                {form.scheduleTimes.map((t, i) => (
                  <div key={i} className="flex items-center gap-1">
                    <Input type="time" className="w-28" value={t} onChange={(e) => setTime(i, e.target.value)} />
                    {form.scheduleTimes.length > 1 && (
                      <Button type="button" variant="ghost" size="icon-xs" onClick={() => removeTime(i)}>
                        <X />
                      </Button>
                    )}
                  </div>
                ))}
                <Button type="button" variant="outline" size="sm" onClick={addTime}>
                  <Plus /> Thêm giờ
                </Button>
              </div>
              {editing && timesChanged && (
                <p className="text-xs text-amber-600">Đổi giờ uống sẽ cập nhật các liều chưa uống còn lại trong ngày.</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Ảnh thuốc (tuỳ chọn)</Label>
              <div className="flex flex-wrap items-center gap-3">
                {previewSrc ? (
                  <img src={previewSrc} alt="Ảnh thuốc" className="size-20 rounded-md border object-cover" />
                ) : (
                  <div className="size-20 rounded-md border border-dashed bg-slate-50 flex items-center justify-center text-slate-400">
                    <ImagePlus className="size-5" />
                  </div>
                )}
                <div className="flex flex-col gap-2">
                  {editing ? (
                    <>
                      <label className="inline-flex cursor-pointer items-center rounded-md border px-3 py-1.5 text-xs font-medium hover:bg-slate-50">
                        {imageBusy ? "Đang tải…" : editing.imageUrl ? "Đổi ảnh" : "Thêm ảnh"}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          disabled={imageBusy || saving}
                          onChange={(e) => {
                            void handleReplaceImage(e.target.files?.[0]);
                            e.currentTarget.value = "";
                          }}
                        />
                      </label>
                      {editing.imageUrl && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={imageBusy || saving}
                          onClick={() => void handleDeleteImage()}
                        >
                          <Trash2 /> Xoá ảnh
                        </Button>
                      )}
                    </>
                  ) : (
                    <>
                      <label className="inline-flex cursor-pointer items-center rounded-md border px-3 py-1.5 text-xs font-medium hover:bg-slate-50">
                        Chọn ảnh
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          disabled={saving}
                          onChange={(e) => {
                            onPickImage(e.target.files?.[0]);
                            e.currentTarget.value = "";
                          }}
                        />
                      </label>
                      {pendingImage && (
                        <Button type="button" variant="ghost" size="sm" onClick={clearPendingImage}>
                          Bỏ chọn
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          </form>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" form="med-plan-form" disabled={saving || imageBusy}>
              {saving && <Loader2 className="animate-spin" />}
              {editing ? "Lưu thay đổi" : "Tạo kế hoạch"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default MedicationPlanView;
