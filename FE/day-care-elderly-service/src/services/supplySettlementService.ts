import api from "./api";
import { cleanParams } from "../types/common";
import type { ApiResponse } from "../types/common";

export type PaymentMethod = "Cash" | "Transfer";
export type SettlementPaymentStatus = "Pending" | "Completed";

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  Cash: "Tiền mặt tại trung tâm",
  Transfer: "Chuyển khoản tại quầy",
};

export interface ElderlySupplySettlementItem {
  supplyTransactionId: number;
  supplyId: number;
  supplyName: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  transactionType: string;
  incidentId: number | null;
  incidentType: string | null;
  occurredAt: string;
  recordedByName: string;
  notes: string | null;
  paymentStatus: SettlementPaymentStatus;
}

export interface ElderlySupplySettlementGroup {
  groupKey: string;
  elderlyId: number;
  memberCode: string;
  elderlyName: string;
  usageDate: string;
  paymentStatus: SettlementPaymentStatus;
  totalAmount: number;
  totalItemsCount: number;
  transactionIds: number[];
  settledAt: string | null;
  settledByName: string | null;
  paymentMethod: PaymentMethod | string | null;
  paymentNote: string | null;
  items: ElderlySupplySettlementItem[];
}

export interface SupplySettlementSummary {
  date: string;
  pendingGroupsCount: number;
  pendingTotalAmount: number;
  completedGroupsCount: number;
  completedTotalAmount: number;
}

export interface SupplySettlementBoard {
  summary: SupplySettlementSummary;
  pendingGroups: ElderlySupplySettlementGroup[];
  completedGroups: ElderlySupplySettlementGroup[];
}

export interface SupplyBoardFilter {
  date?: string;
  includePreviousUnpaid?: boolean;
  allDates?: boolean;
  search?: string;
}

export interface RecordElderlySupplyUsageDto {
  elderlyId: number;
  items: { supplyId: number; quantity: number }[];
  notes?: string;
}

export interface ConfirmSupplyPaymentDto {
  elderlyId: number;
  usageDate: string;
  transactionIds?: number[];
  paymentMethod?: PaymentMethod;
  paymentNote?: string;
}

const BASE = "/api/staff/supply-payments";

export const supplySettlementService = {
  async getBoard(filter: SupplyBoardFilter = {}): Promise<ApiResponse<SupplySettlementBoard>> {
    const res = await api.get(BASE, { params: cleanParams(filter) });
    return res.data;
  },

  async recordDirectUsage(dto: RecordElderlySupplyUsageDto): Promise<ApiResponse<ElderlySupplySettlementGroup>> {
    const res = await api.post(`${BASE}/usage`, dto);
    return res.data;
  },

  async confirmPayment(dto: ConfirmSupplyPaymentDto): Promise<ApiResponse<ElderlySupplySettlementGroup>> {
    const res = await api.post(`${BASE}/confirm`, dto);
    return res.data;
  },
};

export default supplySettlementService;
