import api from "./api";
import type { ApiResponse } from "../types/common";

export interface AddService {
  addServiceId: number;
  code: string;
  serviceName: string;
  category: string;
  description: string;
  details: string[];
  targetAudience: string;
  priceNote: string;
}

const addServiceService = {
  async list(): Promise<ApiResponse<AddService[]>> {
    const response = await api.get<ApiResponse<AddService[]>>("/api/add-services");
    return response.data;
  },
};

export default addServiceService;
