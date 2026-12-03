import api from "./api";
import type { ApiResponse } from "../types/common";
import type { IncidentSeverity } from "./incidentReportService";

export interface IncidentDefinition {
  definitionId: number;
  code: string;
  name: string;
  category: string;
  defaultSeverity: IncidentSeverity;
  criteria: string | null;
  firstAidGuide: string | null;
  requiresDoctorDecision: boolean;
  displayOrder: number;
  isActive: boolean;
}

export interface SaveIncidentDefinitionDto {
  code: string;
  name: string;
  category: string;
  defaultSeverity: IncidentSeverity;
  criteria?: string;
  firstAidGuide?: string;
  requiresDoctorDecision: boolean;
  displayOrder?: number;
}

const BASE = "/api/incident-definitions";

export const incidentDefinitionService = {
  async list(params?: {
    includeInactive?: boolean;
    category?: string;
    severity?: string;
    search?: string;
  }): Promise<ApiResponse<IncidentDefinition[]>> {
    const res = await api.get(BASE, { params });
    return res.data;
  },

  async create(dto: SaveIncidentDefinitionDto): Promise<ApiResponse<IncidentDefinition>> {
    const res = await api.post(BASE, dto);
    return res.data;
  },

  async update(id: number, dto: SaveIncidentDefinitionDto): Promise<ApiResponse<IncidentDefinition>> {
    const res = await api.put(`${BASE}/${id}`, dto);
    return res.data;
  },

  async toggleStatus(id: number): Promise<ApiResponse<IncidentDefinition>> {
    const res = await api.patch(`${BASE}/${id}/toggle-status`);
    return res.data;
  },
};

export default incidentDefinitionService;
