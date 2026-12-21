import { useLiveRefresh } from "../../../services/useLiveRefresh";
import React, { useEffect, useMemo, useState } from "react";
import careLogService from "../../../services/careLogService";
import type { CareLogDay, CareLogEntry, DoseRecord, StaffElderlyToday, StaffIncident } from "../../../services/careLogService";
import { checkVideoFile } from "../../../components/CareLogMedia";
import scheduleService from "../../../services/scheduleService";
import type { ScheduleDay, ScheduleItem, ScheduleWeek } from "../../../services/scheduleService";
import { useAuth } from "../../../context/AuthContext";
import incidentReportService from "../../../services/incidentReportService";
import type { IncidentReport } from "../../../services/incidentReportService";
import { localDate, filterValidImageFiles, MAX_PHOTOS, errorMessage, MANUAL_TYPES, normalizeText } from "./shared";
import type { CareSection, PeopleFilter, PendingDialog } from "./shared";

/** Toàn bộ state, dữ liệu và thao tác của trang care log staff (dùng chung cho các tab) */
export function useCareLog() {
  const [date, setDate] = useState(localDate);
  const [elderly, setElderly] = useState<StaffElderlyToday[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [day, setDay] = useState<CareLogDay | null>(null);
  const [loadingPeople, setLoadingPeople] = useState(true);
  const [loadingDay, setLoadingDay] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [careType, setCareType] = useState("NOTE");
  const [description, setDescription] = useState("");
  const [notes, setNotes] = useState("");
  const [internal, setInternal] = useState(false);
  const [doses, setDoses] = useState<DoseRecord[]>([]);
  const [incidents, setIncidents] = useState<StaffIncident[]>([]);
  const [doseNotes, setDoseNotes] = useState<Record<number, string>>({});
  const [activeIncidentDetail, setActiveIncidentDetail] = useState<{ report: IncidentReport; tab: "handling" | "supplies" | "photos" } | null>(null);
  const [activeSection, setActiveSection] = useState<CareSection>("schedule");
  const [search, setSearch] = useState("");
  const [peopleFilter, setPeopleFilter] = useState<PeopleFilter>("all");
  const [dialog, setDialog] = useState<PendingDialog>(null);
  const [resolveNote, setResolveNote] = useState("");
  const [schedule, setSchedule] = useState<ScheduleDay | null>(null);
  const [week, setWeek] = useState<ScheduleWeek | null>(null);
  const [additionalServices, setAdditionalServices] = useState<import("../../../services/careLogService").AdditionalServiceCareItem[]>([]);
  const [additionalServiceNotes, setAdditionalServiceNotes] = useState<Record<number, string>>({});
  const [confirmingAddonPayment, setConfirmingAddonPayment] = useState<number | null>(null);
  /** Hoạt động trong lịch đang được ghi (form Nhật ký / Chỉ số sẽ gắn PackageActivityId) */
  const [linkActivity, setLinkActivity] = useState<ScheduleItem | null>(null);
  const { user } = useAuth();
  /** Ảnh chọn / chụp ngay trong form "Thêm ghi nhận", tải lên sau khi lưu mục */
  const [pendingPhotos, setPendingPhotos] = useState<File[]>([]);
  const photoPreviews = useMemo(() => pendingPhotos.map((file) => URL.createObjectURL(file)), [pendingPhotos]);
  useEffect(() => () => photoPreviews.forEach((url) => URL.revokeObjectURL(url)), [photoPreviews]);
  /** Video quay / chọn trong form (tối đa 1 video, 60 giây), tải lên sau khi lưu mục */
  const [pendingVideo, setPendingVideo] = useState<File | null>(null);
  const videoPreview = useMemo(() => pendingVideo ? URL.createObjectURL(pendingVideo) : null, [pendingVideo]);
  useEffect(() => () => { if (videoPreview) URL.revokeObjectURL(videoPreview); }, [videoPreview]);
  const [videoProgress, setVideoProgress] = useState<number | null>(null);
  const pickVideo = async (files: FileList | null, apply: (file: File) => void) => {
    const file = files?.[0];
    if (!file) return;
    const problem = await checkVideoFile(file);
    if (problem) { setError(problem); return; }
    setError("");
    apply(file);
  };
  /** Mục nhật ký đang sửa tại chỗ */
  const [editing, setEditing] = useState<{ id: number; description: string; notes: string; internal: boolean } | null>(null);

  const addPendingPhotos = (files: FileList | null) => {
    if (!files?.length) return;
    const { valid, hasInvalid } = filterValidImageFiles(files);
    if (hasInvalid) setError("Chỉ nhận ảnh jpg, png, webp, tối đa 5MB/ảnh.");
    setPendingPhotos((current) => [...current, ...valid].slice(0, MAX_PHOTOS));
  };

  const saveEdit = async () => {
    if (!editing || !editing.description.trim()) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const updated = await careLogService.updateEntry(editing.id, { description: editing.description.trim(), notes: editing.notes.trim() || undefined, isInternal: editing.internal });
      setDay((current) => current ? { ...current, entries: current.entries.map((e) => e.careLogId === updated.careLogId ? { ...e, ...updated } : e) } : current);
      setEditing(null);
      setNotice("Đã cập nhật mục nhật ký.");
      await loadSchedule(selectedId);
    } catch (err: any) { setError(errorMessage(err, "Không sửa được mục nhật ký.")); }
    finally { setSaving(false); }
  };

  const refreshExtras = async () => {
    const [doseRows, incidentRows] = await Promise.all([
      careLogService.getTodayDoses(),
      careLogService.getIncidents(undefined, 30),
    ]);
    setDoses(doseRows);
    setIncidents(incidentRows);
  };

  const loadSchedule = async (elderlyId = selectedId) => {
    if (elderlyId === null) { setSchedule(null); setWeek(null); return; }
    try {
      const [dayRows, weekRows] = await Promise.all([scheduleService.getStaffDay(elderlyId, date), scheduleService.getStaffWeek(elderlyId, date)]);
      setSchedule(dayRows); setWeek(weekRows);
    } catch (err: any) {
      setSchedule(null); setWeek(null);
      setError((current) => current || errorMessage(err, "Không tải được lịch hoạt động."));
    }
  };

  const refreshDay = async (elderlyId = selectedId) => {
    if (elderlyId !== null) setDay(await careLogService.getDay(elderlyId, date));
    await Promise.all([refreshExtras(), loadSchedule(elderlyId)]);
  };

  const loadAdditionalServices = async (elderlyId = selectedId, selectedDate = date) => {
    if (elderlyId === null) { setAdditionalServices([]); return; }
    try { setAdditionalServices(await careLogService.getAdditionalServices(elderlyId, selectedDate)); }
    catch (err: any) { setAdditionalServices([]); setError((current) => current || errorMessage(err, "Không tải được dịch vụ bổ sung.")); }
  };

  const recordAdditionalService = async (serviceId: number) => {
    if (!selectedId) return;
    setSaving(true); setError(""); setNotice("");
    try {
      await careLogService.recordAdditionalService(selectedId, serviceId, additionalServiceNotes[serviceId]?.trim() || undefined);
      setAdditionalServiceNotes((current) => ({ ...current, [serviceId]: "" }));
      setNotice("Đã ghi nhận dịch vụ bổ sung.");
      await refreshDay(selectedId);
      await loadAdditionalServices(selectedId, date);
    } catch (err: any) { setError(errorMessage(err, "Không ghi nhận được dịch vụ bổ sung.")); }
    finally { setSaving(false); }
  };

  const confirmAddonPayment = async (service: import("../../../services/careLogService").AdditionalServiceCareItem) => {
    if (!service.careLogId) return;
    if (!window.confirm(`Xác nhận đã nhận ${service.priceAmount.toLocaleString("vi-VN")} ₫ cho dịch vụ ${service.serviceName} của gia đình?`)) return;
    const note = window.prompt("Ghi chú thu tiền (không bắt buộc):", "Tiền mặt tại trung tâm");
    if (note === null) return;
    setConfirmingAddonPayment(service.careLogId); setError(""); setNotice("");
    try {
      await careLogService.confirmAdditionalServicePayment(service.careLogId, note.trim() || undefined);
      setNotice("Đã xác nhận thu tiền; khoản này được lưu trong lịch sử thanh toán.");
      await loadAdditionalServices(selectedId, date);
    } catch (err: any) { setError(errorMessage(err, "Không xác nhận được thanh toán.")); }
    finally { setConfirmingAddonPayment(null); }
  };

  useLiveRefresh(["health", "incidents", "attendance"], () => refreshDay().catch(() => undefined));

  /** Bấm "Ghi" trên 1 hoạt động: mở đúng form (Chỉ số hoặc Nhật ký) đã điền sẵn loại và tên hoạt động. */
  const startRecording = (item: ScheduleItem) => {
    setLinkActivity(item); setNotice(""); setError("");
    if (item.careType === "VITALS") { setActiveSection("health"); return; }
    setCareType(MANUAL_TYPES.includes(item.careType) ? item.careType : "NOTE");
    setDescription(`${item.activityName}: `);
    setActiveSection("journal");
  };

  const skipActivity = async () => {
    if (dialog?.kind !== "skip" || !selectedId || !resolveNote.trim()) return;
    const { item } = dialog;
    setSaving(true); setError(""); setNotice("");
    try {
      await careLogService.addEntry(selectedId, { careType: "SKIP", description: resolveNote.trim(), isInternal: false, packageActivityId: item.packageActivityId });
      setDialog(null); setResolveNote("");
      setNotice(`Đã bỏ qua "${item.activityName}".`);
      await refreshDay(selectedId);
    } catch (err: any) { setError(errorMessage(err, "Không bỏ qua được hoạt động.")); }
    finally { setSaving(false); }
  };

  useEffect(() => {
    let cancelled = false;
    setLoadingPeople(true);
    setError("");
    careLogService.getTodayElderly().then((people) => {
      if (!cancelled) {
        setElderly(people);
        setSelectedId((current) => current && people.some((person) => person.elderlyId === current) ? current : people[0]?.elderlyId ?? null);
      }
    }).catch((err: any) => {
      if (!cancelled) setError(err?.response?.data?.message || err?.response?.data?.title || `Không tải được danh sách người cao tuổi hôm nay (HTTP ${err?.response?.status ?? "mất kết nối"}).`);
    }).finally(() => { if (!cancelled) setLoadingPeople(false); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      careLogService.getTodayDoses(),
      careLogService.getIncidents(undefined, 30),
    ])
      .then(([doseRows, incidentRows]) => {
        if (cancelled) return;
        setDoses(doseRows);
        setIncidents(incidentRows);
      })
      .catch((err: any) => { if (!cancelled) setError((current) => current || err?.response?.data?.message || "Không tải được thuốc hoặc sự cố."); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (selectedId === null) { setDay(null); return; }
    let cancelled = false;
    setLoadingDay(true);
    setError("");
    careLogService.getDay(selectedId, date).then((result) => { if (!cancelled) setDay(result); })
      .catch((err: any) => { if (!cancelled) { setDay(null); setError(err?.response?.data?.message || "Không tải được carelog ngày đã chọn."); } })
      .finally(() => { if (!cancelled) setLoadingDay(false); });
    return () => { cancelled = true; };
  }, [selectedId, date]);

  useEffect(() => { void loadAdditionalServices(selectedId, date); }, [selectedId, date]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { setLinkActivity(null); setEditing(null); setPendingPhotos([]); setPendingVideo(null); void loadSchedule(selectedId); }, [selectedId, date]); // eslint-disable-line react-hooks/exhaustive-deps

  const selected = useMemo(() => elderly.find((person) => person.elderlyId === selectedId) ?? null, [elderly, selectedId]);
  /** Cảnh báo (sự cố chưa xử lý xong) và thuốc chờ uống theo từng cụ, dùng cho huy hiệu + bộ lọc */
  const personStats = useMemo(() => {
    const stats = new Map<number, { warn: number; med: number }>();
    const bump = (id: number, key: "warn" | "med") => { const cur = stats.get(id) ?? { warn: 0, med: 0 }; stats.set(id, { ...cur, [key]: cur[key] + 1 }); };
    incidents.filter((incident) => incident.status !== "Resolved").forEach((incident) => bump(incident.elderlyId, "warn"));
    doses.filter((dose) => dose.status.toLowerCase() === "pending").forEach((dose) => bump(dose.elderlyId, "med"));
    return stats;
  }, [incidents, doses]);
  const peopleCounts = useMemo(() => ({
    all: elderly.length,
    open: elderly.filter((person) => !person.isClosed).length,
    warn: elderly.filter((person) => (personStats.get(person.elderlyId)?.warn ?? 0) > 0).length,
    med: elderly.filter((person) => (personStats.get(person.elderlyId)?.med ?? 0) > 0).length,
  }), [elderly, personStats]);
  /** Lọc theo tên + chip, rồi xếp cụ cần xử lý (cảnh báo, thuốc chờ) lên đầu, cụ đã chốt xuống cuối */
  const visibleElderly = useMemo(() => {
    const keyword = normalizeText(search.trim());
    const score = (person: StaffElderlyToday) => { const stat = personStats.get(person.elderlyId); return (stat?.warn ?? 0) * 2 + (stat?.med ?? 0); };
    return elderly.filter((person) => {
      if (keyword && !normalizeText(person.fullName).includes(keyword)) return false;
      const stat = personStats.get(person.elderlyId);
      if (peopleFilter === "open") return !person.isClosed;
      if (peopleFilter === "warn") return (stat?.warn ?? 0) > 0;
      if (peopleFilter === "med") return (stat?.med ?? 0) > 0;
      return true;
    }).sort((a, b) => score(b) - score(a) || Number(a.isClosed) - Number(b.isClosed) || a.fullName.localeCompare(b.fullName, "vi"));
  }, [elderly, search, peopleFilter, personStats]);
  const searchRef = React.useRef<HTMLInputElement>(null);
  /** Phím "/" nhảy vào ô tìm cụ (khi không đang gõ ở ô khác) */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
      if (target && (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable)) return;
      event.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // CL-06: xác nhận y tế (MEDICAL_DONE) rồi chốt care log (CLOSE); sau khi chốt BE khóa ghi
  const runDayAction = async (action: "medical" | "close") => {
    if (!selected) return;
    setDialog(null);
    setSaving(true); setError(""); setNotice("");
    try {
      if (action === "medical") await careLogService.markMedicalDone(selected.elderlyId);
      else await careLogService.closeDay(selected.elderlyId);
      setElderly(await careLogService.getTodayElderly());
      await refreshDay(selected.elderlyId);
      setNotice(action === "medical" ? "Đã xác nhận phần y tế hôm nay." : "Đã chốt nhật ký chăm sóc hôm nay.");
    } catch (err: any) {
      const data = err?.response?.data;
      setError(data?.message || (action === "medical" ? "Không xác nhận được phần y tế." : "Không chốt được nhật ký chăm sóc."));
    } finally { setSaving(false); }
  };
  const isToday = date === localDate();

  const vitalsToday = (day?.entries ?? []).filter((entry) => entry.careType === "VITALS").sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
  const journalEntries = (day?.entries ?? []).filter((entry) => entry.careType !== "ADDON");

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedId || !description.trim()) return;
    const linked = linkActivity;
    // Ghi từ lịch: chữ điền sẵn "Tên hoạt động: " chưa phải nội dung
    if (linked && description.trim() === `${linked.activityName}:`) {
      setError("Vui lòng ghi thêm nội dung sau tên hoạt động (ví dụ: ăn hết 80%, cụ hợp tác tốt).");
      return;
    }
    setSaving(true); setError(""); setNotice("");
    let entry: CareLogEntry | null = null;
    try {
      entry = await careLogService.addEntry(selectedId, {
        careType, description: description.trim(), notes: notes.trim() || undefined, isInternal: internal,
        packageActivityId: linked && linked.careType !== "VITALS" ? linked.packageActivityId : undefined,
      });
      setDescription(""); setNotes(""); setLinkActivity(null);
      let photoNote = "";
      if (pendingPhotos.length) {
        try {
          const photos = await careLogService.uploadPhotos(entry.careLogId, pendingPhotos);
          entry = { ...entry, photos };
          photoNote = ` kèm ${photos.length} ảnh`;
          setPendingPhotos([]);
        } catch (err: any) {
          // Mục đã lưu; ảnh lỗi thì giữ lại để staff thử "+ Thêm ảnh" ở mục đó
          setError(errorMessage(err, "Đã lưu ghi nhận nhưng tải ảnh lỗi, hãy thử lại bằng nút \"+ Thêm ảnh\"."));
          setPendingPhotos([]);
        }
      }
      if (pendingVideo) {
        try {
          setVideoProgress(0);
          const video = await careLogService.uploadVideo(entry.careLogId, pendingVideo, setVideoProgress);
          entry = { ...entry, photos: [...entry.photos, video] };
          photoNote += " kèm video";
        } catch (err: any) {
          // Mục đã lưu; video lỗi thì staff thử lại bằng "+ Thêm video" ở mục đó
          setError(errorMessage(err, "Đã lưu ghi nhận nhưng tải video lỗi, hãy thử lại bằng nút \"+ Thêm video\"."));
        } finally {
          setPendingVideo(null);
          setVideoProgress(null);
        }
      }
      const saved = entry;
      setDay((current) => current ? { ...current, entries: [...current.entries, saved].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt)) } : current);
      setNotice(`${linked ? `Đã ghi "${linked.activityName}"` : "Đã lưu ghi nhận chăm sóc"}${photoNote}.`);
      const people = await careLogService.getTodayElderly(); setElderly(people);
      await loadSchedule(selectedId);
      if (linked) setActiveSection("schedule");
    } catch (err: any) {
      setError(err?.response?.data?.message || "Không thể lưu carelog. Vui lòng thử lại.");
    } finally { setSaving(false); }
  };

  const handleVitals = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedId) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const numeric = (key: string) => { const raw = String(form.get(key) ?? "").trim(); return raw ? Number(raw) : undefined; };
    setSaving(true); setError(""); setNotice("");
    try {
      const result = await careLogService.recordVitals(selectedId, {
        systolicBp: numeric("systolicBp"), diastolicBp: numeric("diastolicBp"), heartRate: numeric("heartRate"),
        spO2: numeric("spO2"), temperature: numeric("temperature"), bloodGlucose: numeric("bloodGlucose"),
        notes: String(form.get("notes") ?? "").trim() || undefined,
        packageActivityId: linkActivity?.careType === "VITALS" ? linkActivity.packageActivityId : undefined,
      });
      setNotice(result.warnings.length ? `Đã lưu chỉ số. Cảnh báo: ${result.warnings.join("; ")}` : "Đã lưu chỉ số sức khỏe.");
      formElement.reset();
      setLinkActivity(null);
      await refreshDay(selectedId);
    } catch (err: any) { setError(errorMessage(err, "Không ghi được chỉ số.")); }
    finally { setSaving(false); }
  };

  const openIncidentDetail = async (incidentId: number, tab: "handling" | "supplies" | "photos") => {
    setError("");
    try {
      const res = await incidentReportService.get(incidentId);
      if (res.success && res.data) {
        setActiveIncidentDetail({ report: res.data, tab });
      } else {
        setError(res.message || "Không tải được chi tiết sự cố.");
      }
    } catch (err: any) {
      setError(errorMessage(err, "Không tải được chi tiết sự cố."));
    }
  };

  const uploadEntryPhotos = async (entry: CareLogEntry, files: FileList | null) => {
    if (!files?.length) return;
    setSaving(true); setError(""); setNotice("");
    try { await careLogService.uploadPhotos(entry.careLogId, Array.from(files)); await refreshDay(); setNotice("Đã tải ảnh lên."); }
    catch (err: any) { setError(err?.response?.data?.message || "Không tải được ảnh."); }
    finally { setSaving(false); }
  };

  const removePhoto = async (photoId: number) => {
    setSaving(true); setError("");
    try { await careLogService.deletePhoto(photoId); await refreshDay(); setNotice("Đã xóa."); }
    catch (err: any) { setError(err?.response?.data?.message || "Không xóa được."); }
    finally { setSaving(false); }
  };

  const uploadEntryVideo = async (entry: CareLogEntry, file: File) => {
    setSaving(true); setError(""); setNotice(""); setVideoProgress(0);
    try { await careLogService.uploadVideo(entry.careLogId, file, setVideoProgress); await refreshDay(); setNotice("Đã tải video lên, gia đình xem được trong nhật ký chăm sóc."); }
    catch (err: any) { setError(err?.response?.data?.message || "Không tải được video."); }
    finally { setSaving(false); setVideoProgress(null); }
  };

  return { date, setDate, elderly, setElderly, selectedId, setSelectedId, day, setDay, loadingPeople, setLoadingPeople, loadingDay, setLoadingDay, saving, setSaving, error, setError, notice, setNotice, careType, setCareType, description, setDescription, notes, setNotes, internal, setInternal, doses, setDoses, incidents, setIncidents, doseNotes, setDoseNotes, activeIncidentDetail, setActiveIncidentDetail, activeSection, setActiveSection, search, setSearch, peopleFilter, setPeopleFilter, dialog, setDialog, resolveNote, setResolveNote, schedule, setSchedule, week, setWeek, additionalServices, setAdditionalServices, additionalServiceNotes, setAdditionalServiceNotes, confirmingAddonPayment, setConfirmingAddonPayment, linkActivity, setLinkActivity, user, pendingPhotos, setPendingPhotos, photoPreviews, pendingVideo, setPendingVideo, videoPreview, videoProgress, setVideoProgress, pickVideo, editing, setEditing, addPendingPhotos, saveEdit, refreshExtras, loadSchedule, refreshDay, loadAdditionalServices, recordAdditionalService, confirmAddonPayment, startRecording, skipActivity, selected, personStats, peopleCounts, visibleElderly, searchRef, runDayAction, isToday, vitalsToday, journalEntries, submit, handleVitals, openIncidentDetail, uploadEntryPhotos, removePhoto, uploadEntryVideo };
}

export type CareLogContext = ReturnType<typeof useCareLog>;
