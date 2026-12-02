import api from "./api";
import type { ApiResponse } from "../types/common";

/** Gia đình đánh giá dịch vụ theo tháng (BE: ServiceFeedbackController) */
export interface StaffCandidate {
  staffId: number;
  fullName: string;
  position: string | null;
}

export interface StaffRating {
  staffId: number;
  staffName: string;
  stars: number;
  comment: string | null;
}

export interface Feedback {
  feedbackId: number;
  elderlyId: number;
  elderlyName: string;
  familyName: string;
  month: string;
  overallRating: number;
  careRating: number;
  mealRating: number;
  attitudeRating: number;
  hygieneRating: number;
  comment: string | null;
  createdAt: string;
  updatedAt: string | null;
  staffRatings: StaffRating[];
}

export interface FamilyFeedbackPage {
  month: string;
  editable: boolean;
  feedback: Feedback | null;
  staffCandidates: StaffCandidate[];
}

export interface SaveFeedbackInput {
  elderlyId: number;
  overallRating: number;
  careRating: number;
  mealRating: number;
  attitudeRating: number;
  hygieneRating: number;
  comment?: string;
  staffRatings: { staffId: number; stars: number; comment?: string }[];
}

export interface FeedbackSummary {
  month: string;
  feedbackCount: number;
  averageOverall: number | null;
  averageCare: number | null;
  averageMeal: number | null;
  averageAttitude: number | null;
  averageHygiene: number | null;
  overallDistribution: number[];
  lowRatingCount: number;
  staff: { staffId: number; staffName: string; position: string | null; averageStars: number; ratingCount: number }[];
}

/** 4 tiêu chí chấm điểm, dùng chung cho form gia đình và trang quản lý */
export const FEEDBACK_CRITERIA = [
  { key: "careRating", label: "Chăm sóc" },
  { key: "mealRating", label: "Ăn uống" },
  { key: "attitudeRating", label: "Thái độ phục vụ" },
  { key: "hygieneRating", label: "Vệ sinh" },
] as const;

export const SATISFACTION_LABELS = ["", "Rất không hài lòng", "Không hài lòng", "Bình thường", "Hài lòng", "Rất hài lòng"];

const feedbackService = {
  async getMine(elderlyId: number, month?: string): Promise<ApiResponse<FamilyFeedbackPage>> {
    return (await api.get("/api/family/feedback", { params: { elderlyId, month } })).data;
  },
  async save(input: SaveFeedbackInput): Promise<ApiResponse<Feedback>> {
    return (await api.put("/api/family/feedback", input)).data;
  },
  async summary(month?: string): Promise<ApiResponse<FeedbackSummary>> {
    return (await api.get("/api/center/feedback/summary", { params: { month } })).data;
  },
  async list(month?: string): Promise<ApiResponse<Feedback[]>> {
    return (await api.get("/api/center/feedback", { params: { month } })).data;
  },
};

export default feedbackService;
