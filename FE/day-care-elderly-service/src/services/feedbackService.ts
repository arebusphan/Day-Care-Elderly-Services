import api from "./api";
import type { ApiResponse } from "../types/common";

/**
 * Gia đình đánh giá dịch vụ theo tháng (BE: ServiceFeedbackController).
 * Phiếu v2 tham khảo mẫu BYT 3869 + CAHPS Nursing Home Family: 6 nhóm câu 1–5 (0 = không áp dụng),
 * điểm chung 0–10, % đáp ứng mong đợi, có giới thiệu không, 2 câu ý kiến, chấm sao + thẻ khen nhân viên.
 */
export interface FeedbackQuestion {
  key: string;
  text: string;
}

export interface FeedbackSection {
  key: string;
  title: string;
  hint: string | null;
  questions: FeedbackQuestion[];
}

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
  tags: string[];
}

export type Recommend = "Yes" | "Maybe" | "No";

export interface Feedback {
  feedbackId: number;
  elderlyId: number;
  elderlyName: string;
  familyName: string;
  respondentRelation: string | null;
  month: string;
  isLegacy: boolean;
  answers: Record<string, number>;
  overallScore: number;
  expectationPercent: number | null;
  recommend: Recommend | null;
  bestThing: string | null;
  improveThing: string | null;
  comment: string | null;
  isLow: boolean;
  createdAt: string;
  updatedAt: string | null;
  staffRatings: StaffRating[];
}

export interface FamilyFeedbackPage {
  month: string;
  editable: boolean;
  elderlyName: string;
  relation: string | null;
  daysAttended: number;
  sections: FeedbackSection[];
  staffTags: string[];
  feedback: Feedback | null;
  staffCandidates: StaffCandidate[];
}

export interface SaveFeedbackInput {
  elderlyId: number;
  answers: Record<string, number>;
  overallScore: number;
  expectationPercent: number;
  recommend: Recommend;
  bestThing?: string;
  improveThing?: string;
  staffRatings: { staffId: number; stars: number; comment?: string; tags: string[] }[];
}

export interface FeedbackSummary {
  month: string;
  feedbackCount: number;
  averageScore: number | null;
  /** [0–6 chưa hài lòng, 7–8 khá, 9–10 rất hài lòng] */
  scoreGroups: number[];
  averageExpectation: number | null;
  recommendYes: number;
  recommendMaybe: number;
  recommendNo: number;
  recommendPercent: number | null;
  lowCount: number;
  sections: {
    key: string;
    title: string;
    average: number | null;
    questions: { key: string; text: string; average: number | null; count: number }[];
  }[];
  staff: {
    staffId: number;
    staffName: string;
    position: string | null;
    averageStars: number;
    ratingCount: number;
    tagCounts: Record<string, number>;
  }[];
}

/** Thang 1–5 theo mẫu khảo sát hài lòng của Bộ Y tế */
export const SATISFACTION_LABELS = ["Không áp dụng", "Rất không hài lòng", "Không hài lòng", "Bình thường", "Hài lòng", "Rất hài lòng"];

export const RECOMMEND_OPTIONS: { value: Recommend; label: string }[] = [
  { value: "Yes", label: "Chắc chắn có" },
  { value: "Maybe", label: "Có thể" },
  { value: "No", label: "Không" },
];

export const scoreLabel = (s: number) =>
  s <= 4 ? "Rất chưa hài lòng" : s <= 6 ? "Chưa hài lòng" : s <= 8 ? "Hài lòng" : "Rất hài lòng";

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
  async questions(): Promise<ApiResponse<FeedbackSection[]>> {
    return (await api.get("/api/center/feedback/questions")).data;
  },
};

export default feedbackService;
