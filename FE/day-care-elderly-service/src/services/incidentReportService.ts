import api from "./api";
import { cleanParams } from "../types/common";
import type { ApiResponse, PagedResult } from "../types/common";

export type IncidentStatus = "Open" | "InProgress" | "Resolved";
export type IncidentSeverity = "Low" | "Medium" | "High" | "Critical";
export type MedicalDecision = "Monitor" | "FirstAid" | "TransferHospital" | "ConsultFamily";

export const INCIDENT_STATUS_LABEL: Record<IncidentStatus, string> = {
  Open: "Mới",
  InProgress: "Đang xử lý",
  Resolved: "Đã xử lý",
};

export const INCIDENT_SEVERITY_LABEL: Record<IncidentSeverity, string> = {
  Low: "Thấp",
  Medium: "Trung bình",
  High: "Cao",
  Critical: "Nghiêm trọng",
};

export const MEDICAL_DECISION_LABEL: Record<MedicalDecision, string> = {
  Monitor: "Theo dõi tại trung tâm",
  FirstAid: "Sơ cứu & xử trí y tế",
  TransferHospital: "Chuyển viện cấp cứu",
  ConsultFamily: "Liên hệ gia đình phối hợp",
};

export interface IncidentReport {
  incidentId: number;
  elderlyId: number;
  elderlyName: string;
  centerId: number;
  centerName: string;
  reportedBy: number;
  reportedByName: string;
  incidentType: string;
  severity: IncidentSeverity;
  description: string;
  occurredAt: string;
  reportedAt: string;
  status: IncidentStatus;
  resolutionNotes: string | null;
  resolvedAt: string | null;
  isSupplyConfirmed: boolean;
  handledBy: number | null;
  handledByName: string | null;
  handlingActions: string | null;
  hospitalName: string | null;
  hospitalTransferAt: string | null;
  hospitalEscort: string | null;
  photoUrls: string[];
  supplyChargeAmount: number;
  incidentDefinitionId?: number | null;
  definitionCode?: string | null;
  definitionCategory?: string | null;
  definitionCriteria?: string | null;
  firstAidGuide?: string | null;
  requiresDoctorDecision?: boolean;
  medicalDecision?: MedicalDecision | null;
  medicalDecisionLabel?: string | null;
  decisionBy?: number | null;
  decisionByName?: string | null;
  decisionByPosition?: string | null;
  decisionNotes?: string | null;
  decisionAt?: string | null;
}

export interface IncidentSupplyUsage {
  supplyTransactionId: number;
  supplyId: number;
  supplyName: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  occurredAt: string;
  recordedByName: string;
  notes: string | null;
}

export interface IncidentFilter {
  pageNumber?: number;
  pageSize?: number;
  status?: string;
  severity?: string;
  elderlyId?: number;
  isSupplyConfirmed?: boolean;
  medicalDecision?: string;
  search?: string;
}

export interface CreateIncidentReportDto {
  elderlyId: number;
  incidentDefinitionId?: number;
  incidentType: string;
  severity: IncidentSeverity;
  description: string;
  occurredAt?: string;
}

export interface UpdateIncidentReportDto {
  incidentType: string;
  severity: IncidentSeverity;
  incidentDefinitionId?: number;
  description: string;
  occurredAt?: string;
  resolutionNotes?: string;
  handledBy?: number;
  handlingActions?: string;
  hospitalName?: string;
  hospitalTransferAt?: string;
  hospitalEscort?: string;
}

export interface RecordMedicalDecisionDto {
  medicalDecision: MedicalDecision;
  decisionBy?: number;
  decisionNotes?: string;
  severity?: IncidentSeverity;
  handlingActions?: string;
  hospitalName?: string;
  hospitalTransferAt?: string;
  hospitalEscort?: string;
  nextStatus?: IncidentStatus;
}

export interface MedicalStaffOption {
  userId: number;
  fullName: string;
  email: string;
  position: string;
  qualification: string | null;
  isDoctor: boolean;
  isMedicalDecisionMaker: boolean;
  roleLabel: string;
}

export interface ElderlyOption {
  elderlyId: number;
  memberCode: string;
  fullName: string;
  mobilityStatus: string;
  allergies: string | null;
  medicalHistory: string | null;
}

export interface SupplyOption {
  supplyId: number;
  supplyName: string;
  unit: string;
  minimumStock?: number;
  quantityInStock: number;
  unitPrice: number;
  expiryDate?: string | null;
}

const BASE = "/api/incident-reports";

export const incidentReportService = {
  async list(filter: IncidentFilter): Promise<ApiResponse<PagedResult<IncidentReport>>> {
    const res = await api.get(BASE, { params: cleanParams(filter) });
    return res.data;
  },

  async get(id: number): Promise<ApiResponse<IncidentReport>> {
    const res = await api.get(`${BASE}/${id}`);
    return res.data;
  },

  async create(dto: CreateIncidentReportDto): Promise<ApiResponse<IncidentReport>> {
    const res = await api.post(BASE, dto);
    return res.data;
  },

  async update(id: number, dto: UpdateIncidentReportDto): Promise<ApiResponse<IncidentReport>> {
    const res = await api.put(`${BASE}/${id}`, dto);
    return res.data;
  },

  async updateStatus(id: number, status: IncidentStatus, resolutionNotes?: string): Promise<ApiResponse<IncidentReport>> {
    const res = await api.patch(`${BASE}/${id}/status`, { status, resolutionNotes });
    return res.data;
  },

  async confirmSupply(id: number, isSupplyConfirmed: boolean, notes?: string): Promise<ApiResponse<IncidentReport>> {
    const res = await api.patch(`${BASE}/${id}/supply-confirmation`, { isSupplyConfirmed, notes });
    return res.data;
  },

  /** F-14: vật tư đã dùng cho sự cố */
  async getSupplies(id: number): Promise<ApiResponse<IncidentSupplyUsage[]>> {
    const res = await api.get(`${BASE}/${id}/supplies`);
    return res.data;
  },

  /** F-14: ghi vật tư đã dùng → trừ kho, cộng phí riêng, báo gia đình */
  async recordSupplies(id: number, items: { supplyId: number; quantity: number }[], notes?: string): Promise<ApiResponse<IncidentSupplyUsage[]>> {
    const res = await api.post(`${BASE}/${id}/supplies`, { items, notes });
    return res.data;
  },

  async uploadPhotos(id: number, files: File[]): Promise<ApiResponse<string[]>> {
    const form = new FormData();
    files.forEach((f) => form.append("files", f));
    const res = await api.post(`${BASE}/${id}/photos`, form, { headers: { "Content-Type": "multipart/form-data" } });
    return res.data;
  },

  async remove(id: number): Promise<ApiResponse<boolean>> {
    const res = await api.delete(`${BASE}/${id}`);
    return res.data;
  },

  async recordMedicalDecision(id: number, dto: RecordMedicalDecisionDto): Promise<ApiResponse<IncidentReport>> {
    const res = await api.patch(`${BASE}/${id}/medical-decision`, dto);
    return res.data;
  },

  async getMedicalStaff(): Promise<ApiResponse<MedicalStaffOption[]>> {
    const res = await api.get(`${BASE}/medical-staff`);
    return res.data;
  },

  async getElderlyOptions(search?: string): Promise<ApiResponse<ElderlyOption[]>> {
    const res = await api.get(`${BASE}/elderly-options`, { params: cleanParams({ search }) });
    return res.data;
  },

  async getSupplyOptions(search?: string): Promise<ApiResponse<SupplyOption[]>> {
    const res = await api.get(`${BASE}/supply-options`, { params: cleanParams({ search }) });
    return res.data;
  },
};

export default incidentReportService;
