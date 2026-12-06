import api from "./api";
import type { ApiResponse } from "../types/common";

export interface FamilyPackageRegistration {
  registrationId: number;
  registrationCode: string;
  elderlyId: number;
  elderlyName: string;
  packageName: string;
  registrationType: string;
  startDate: string;
  endDate: string | null;
  totalAmount: number;
  status: string;
  createdAt: string;
}

export interface FamilyAddServiceRegistration {
  addServiceRegistrationId: number;
  serviceCode: string;
  serviceName: string;
  category: string;
  elderlyId: number;
  elderlyName: string;
  status: "Pending" | "Approved" | "Rejected" | "Cancelled" | "Completed" | string;
  requestNote: string | null;
  centerNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

const familyServicesService = {
  async packages(): Promise<ApiResponse<FamilyPackageRegistration[]>> {
    return (await api.get<ApiResponse<FamilyPackageRegistration[]>>("/api/family/services")).data;
  },
  async addServiceRegistrations(): Promise<ApiResponse<FamilyAddServiceRegistration[]>> {
    return (await api.get<ApiResponse<FamilyAddServiceRegistration[]>>("/api/family/add-service-registrations")).data;
  },
  async requestAddService(input: { serviceCode: string; elderlyId: number; requestNote?: string }): Promise<ApiResponse<FamilyAddServiceRegistration>> {
    return (await api.post<ApiResponse<FamilyAddServiceRegistration>>("/api/family/add-service-registrations", input)).data;
  },
  async cancelAddServiceRegistration(id: number): Promise<ApiResponse<FamilyAddServiceRegistration>> {
    return (await api.post<ApiResponse<FamilyAddServiceRegistration>>(`/api/family/add-service-registrations/${id}/cancel`)).data;
  },
};

export default familyServicesService;
