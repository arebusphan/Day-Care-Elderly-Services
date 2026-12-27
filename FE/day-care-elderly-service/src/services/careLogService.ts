import api from "./api";

export interface CareLogPhoto {
  photoId: number;
  careLogId: number;
  url: string;
  uploadedAt: string;
  /** "Image" | "Video" (video care log) */
  mediaType?: "Image" | "Video";
  /** Thời lượng video (giây) */
  durationSec?: number | null;
}

/** Giới hạn video care log, khớp với BE (CareLogService.MaxVideo*) */
export const VIDEO_LIMITS = {
  maxBytes: 50 * 1024 * 1024,
  maxSeconds: 60,
  types: ["video/mp4", "video/quicktime", "video/webm", "video/x-m4v"],
} as const;

export interface CareLogEntry {
  careLogId: number;
  elderlyId: number;
  careType: string;
  description: string;
  notes: string | null;
  data: Record<string, unknown> | null;
  isInternal: boolean;
  centerActivityId: number | null;
  activityName: string | null;
  /** Hoạt động trong lịch của gói mà mục này hoàn thành */
  packageActivityId?: number | null;
  recordedAt: string;
  staffId: number;
  staffName: string;
  jobTitle: string;
  photos: CareLogPhoto[];
  /** Lần sửa gần nhất (chỉ staff nhận được) */
  editedAt?: string | null;
  editReason?: string | null;
}

/** 1 hoạt động trong lịch hôm nay và các cụ cần ghi */
export interface TodayActivity {
  startTime: string;
  endTime: string;
  activityName: string;
  careType: string;
  elderly: {
    elderlyId: number;
    fullName: string;
    allergies: string | null;
    packageActivityId: number;
    status: "Pending" | "Overdue" | "Done" | "Skipped";
    checkedIn: boolean;
    isClosed: boolean;
    recordedAt: string | null;
    note: string | null;
  }[];
}

export interface CareLogDay {
  elderlyId: number;
  elderlyName: string;
  date: string;
  isMedicalDone: boolean;
  medicalDoneAt: string | null;
  isClosed: boolean;
  canWrite?: boolean;
  closedAt: string | null;
  closedBy: string | null;
  entries: CareLogEntry[];
}

export interface AdditionalServiceCareItem {
  addServiceId: number;
  serviceCode: string;
  serviceName: string;
  registrationSource: string;
  isRecorded: boolean;
  careLogId: number | null;
  recordedAt: string | null;
  notes: string | null;
  priceAmount: number;
  priceUnit: string;
  paymentStatus: "Pending" | "Paid" | string | null;
  paymentConfirmedAt: string | null;
}

export interface StaffElderlyToday {
  elderlyId: number;
  fullName: string;
  dateOfBirth: string | null;
  gender: string | null;
  mobilityStatus: string | null;
  allergies: string | null;
  checkInAt: string | null;
  checkOutAt: string | null;
  entryCount: number;
  lastRecordedAt: string | null;
  isMedicalDone: boolean;
  isClosed: boolean;
  canWrite?: boolean;
}

export interface CreateCareLogEntry {
  careType: string;
  description: string;
  notes?: string;
  data?: Record<string, unknown>;
  isInternal: boolean;
  /** Gắn với hoạt động trong lịch; bắt buộc khi careType = "SKIP" */
  packageActivityId?: number;
}

export interface DoseRecord {
  medicationRecordId: number;
  medicationPlanId: number;
  elderlyId: number;
  elderlyName: string;
  medicationName: string;
  dosage: string;
  instructions: string | null;
  scheduledAt: string;
  status: string;
  statusLabel: string;
  recordedAt: string | null;
  notes: string | null;
  staffName: string;
}

export interface StaffIncident {
  incidentId: number;
  elderlyId: number;
  elderlyName: string;
  incidentType: string;
  severity: string;
  description: string;
  occurredAt: string;
  reportedAt: string;
  reportedByName: string;
  status: string;
  resolutionNotes: string | null;
  resolvedAt: string | null;
  handlingActions?: string | null;
  hospitalName?: string | null;
  hospitalTransferAt?: string | null;
  hospitalEscort?: string | null;
  photoUrls?: string[];
  supplyChargeAmount?: number;
  incidentDefinitionId?: number | null;
  definitionCriteria?: string | null;
  firstAidGuide?: string | null;
  requiresDoctorDecision?: boolean;
  medicalDecision?: string | null;
  medicalDecisionLabel?: string | null;
  decisionBy?: number | null;
  decisionByName?: string | null;
  decisionByPosition?: string | null;
  decisionNotes?: string | null;
  decisionAt?: string | null;
}

export interface RecordVitalsInput {
  systolicBp?: number;
  diastolicBp?: number;
  heartRate?: number;
  spO2?: number;
  temperature?: number;
  bloodGlucose?: number;
  packageActivityId?: number;
  notes?: string;
}

export interface VitalsResult {
  entry: CareLogEntry;
  warnings: string[];
  severity: string | null;
  incidentId: number | null;
}

interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}

const careLogService = {
  async getTodayElderly(): Promise<StaffElderlyToday[]> {
    const response = await api.get<ApiResponse<StaffElderlyToday[]>>("/api/staff/elderly/today");
    return response.data.data ?? (response.data as unknown as StaffElderlyToday[]);
  },
  async getTodayActivities(): Promise<TodayActivity[]> {
    const response = await api.get<ApiResponse<TodayActivity[]>>("/api/staff/care-logs/today-activities");
    return response.data.data ?? [];
  },
  async getDay(elderlyId: number, date: string): Promise<CareLogDay> {
    const response = await api.get<ApiResponse<CareLogDay>>(`/api/staff/care-logs/${elderlyId}`, { params: { date } });
    return response.data.data;
  },
  async getAdditionalServices(elderlyId: number, date: string): Promise<AdditionalServiceCareItem[]> {
    const response = await api.get<ApiResponse<AdditionalServiceCareItem[]>>(`/api/staff/care-logs/${elderlyId}/additional-services`, { params: { date } });
    return response.data.data ?? [];
  },
  async recordAdditionalService(elderlyId: number, addServiceId: number, notes?: string): Promise<CareLogEntry> {
    const response = await api.post<ApiResponse<CareLogEntry>>(`/api/staff/care-logs/${elderlyId}/additional-services`, { addServiceId, notes });
    return response.data.data;
  },
  async confirmAdditionalServicePayment(careLogId: number, notes?: string): Promise<AdditionalServiceCareItem> {
    const response = await api.post<ApiResponse<AdditionalServiceCareItem>>(`/api/staff/care-logs/additional-services/${careLogId}/confirm-payment`, { notes });
    return response.data.data;
  },
  async addEntry(elderlyId: number, entry: CreateCareLogEntry): Promise<CareLogEntry> {
    const response = await api.post<ApiResponse<CareLogEntry>>(`/api/staff/care-logs/${elderlyId}`, entry);
    return response.data.data;
  },
  /** Sửa nội dung mục nhật ký do chính mình ghi hôm nay (trước khi chốt ngày) */
  async updateEntry(careLogId: number, input: { description: string; notes?: string; isInternal: boolean; reason: string }): Promise<CareLogEntry> {
    const response = await api.put<ApiResponse<CareLogEntry>>(`/api/staff/care-logs/entries/${careLogId}`, input);
    return response.data.data;
  },
  async uploadPhotos(careLogId: number, files: File[], reason?: string): Promise<CareLogPhoto[]> {
    const form = new FormData();
    files.forEach((file) => form.append("files", file));
    if (reason) form.append("reason", reason);
    const response = await api.post<ApiResponse<CareLogPhoto[]>>(`/api/staff/care-logs/entries/${careLogId}/photos`, form, { headers: { "Content-Type": "multipart/form-data" } });
    return response.data.data ?? [];
  },
  /** Tải 1 video ngắn cho mục care log (≤ 60 giây, ≤ 50MB); onProgress nhận % đã tải */
  async uploadVideo(careLogId: number, file: File, onProgress?: (percent: number) => void, reason?: string): Promise<CareLogPhoto> {
    const form = new FormData();
    form.append("file", file);
    if (reason) form.append("reason", reason);
    const response = await api.post<ApiResponse<CareLogPhoto>>(`/api/staff/care-logs/entries/${careLogId}/videos`, form, {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: 5 * 60 * 1000,
      onUploadProgress: (event) => { if (onProgress && event.total) onProgress(Math.round((event.loaded / event.total) * 100)); },
    });
    return response.data.data;
  },
  /** Xoá ảnh hoặc video của mục care log */
  async deletePhoto(photoId: number, reason: string): Promise<void> {
    await api.delete(`/api/staff/care-logs/photos/${photoId}`, { params: { reason } });
  },
  async recordVitals(elderlyId: number, input: RecordVitalsInput): Promise<VitalsResult> {
    const response = await api.post<ApiResponse<VitalsResult>>(`/api/staff/care-logs/${elderlyId}/vitals`, input);
    return response.data.data;
  },
  /** CL-06: xác nhận đã đo chỉ số và ghi nhận hết liều thuốc tới giờ */
  async markMedicalDone(elderlyId: number, notes?: string): Promise<CareLogEntry> {
    const response = await api.post<ApiResponse<CareLogEntry>>(`/api/staff/care-logs/${elderlyId}/medical-done`, { notes });
    return response.data.data;
  },
  /** CL-06: chốt care log hôm nay; sau đó không ghi thêm được */
  async closeDay(elderlyId: number, notes?: string): Promise<CareLogEntry> {
    const response = await api.post<ApiResponse<CareLogEntry>>(`/api/staff/care-logs/${elderlyId}/close`, { notes });
    return response.data.data;
  },
  async getTodayDoses(status?: string): Promise<DoseRecord[]> {
    const response = await api.get<ApiResponse<DoseRecord[]>>("/api/staff/doses/today", {
      params: status ? { status } : undefined,
    });
    return response.data.data ?? [];
  },
  async updateDose(id: number, status: "Given" | "Refused" | "Missed", notes?: string): Promise<DoseRecord> {
    const response = await api.patch<ApiResponse<DoseRecord>>(`/api/staff/doses/${id}`, { status, notes });
    return response.data.data;
  },
  async getIncidents(status?: string, days = 30): Promise<StaffIncident[]> {
    const response = await api.get<ApiResponse<StaffIncident[]>>("/api/staff/incidents", { params: { status, days } });
    return response.data.data ?? [];
  },
  async createIncident(input: { elderlyId: number; incidentDefinitionId?: number; incidentType: string; severity?: string; description: string }): Promise<StaffIncident> {
    const response = await api.post<ApiResponse<StaffIncident>>("/api/staff/incidents", input);
    return response.data.data;
  },
  async updateIncident(id: number, status: "InProgress" | "Resolved", resolutionNotes?: string): Promise<StaffIncident> {
    const response = await api.patch<ApiResponse<StaffIncident>>(`/api/staff/incidents/${id}`, { status, resolutionNotes });
    return response.data.data;
  },
};

export default careLogService;
