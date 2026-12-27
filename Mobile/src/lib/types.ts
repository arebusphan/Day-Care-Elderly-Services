// Kiểu dữ liệu trả về từ BE (giống FE web: services/careLogService.ts, scheduleService.ts, ...)

export interface User {
  userId: number;
  email: string;
  fullName: string;
  phoneNumber?: string | null;
  roles: string[];
}
export interface AuthResult { token: string; expiresAt: string; user: User; refreshToken?: string | null; refreshTokenExpiresAt?: string | null }

/** mediaType "Video" = video ngắn của mục care log */
export interface Photo { photoId: number; careLogId: number; url: string; uploadedAt: string; mediaType?: "Image" | "Video"; durationSec?: number | null }
export interface CareLogEntry {
  careLogId: number;
  elderlyId: number;
  careType: string;
  description: string;
  notes: string | null;
  data: Record<string, unknown> | null;
  isInternal: boolean;
  packageActivityId?: number | null;
  /** Lần sửa gần nhất (chỉ staff nhận được) */
  editedAt?: string | null;
  editReason?: string | null;
  recordedAt: string;
  staffId: number;
  staffName: string;
  photos: Photo[];
}
export interface CareLogDay {
  elderlyId: number;
  elderlyName: string;
  date: string;
  isMedicalDone: boolean;
  isClosed: boolean;
  canWrite?: boolean;
  closedBy: string | null;
  entries: CareLogEntry[];
}

export type ScheduleStatus = "Done" | "Skipped" | "Overdue" | "Pending";
export interface ScheduleItem {
  packageActivityId: number;
  startTime: string;
  endTime: string;
  activityName: string;
  purpose: string | null;
  careType: string;
  targetMinutes: number | null;
  performerRole: string;
  isRequired: boolean;
  conditionCode: string | null;
  status: ScheduleStatus;
  careLogId: number | null;
  recordedAt: string | null;
  staffName: string | null;
  note: string | null;
}
export interface ScheduleDay {
  elderlyId: number;
  elderlyName: string;
  date: string;
  packageId: number | null;
  packageName: string | null;
  chronicConditions: string[];
  requiredCount: number;
  doneCount: number;
  skippedCount: number;
  items: ScheduleItem[];
}

export interface ElderlyInGroup {
  elderlyId: number;
  fullName: string;
  dateOfBirth: string | null;
  gender: string | null;
  mobilityStatus: string;
  careNotes: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
}
export interface MyGroup { groupName?: string; groupType?: string; elderlyList: ElderlyInGroup[] }

export interface Attendance {
  attendanceId: number;
  elderlyId: number;
  elderlyName: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  status: string;
}
export interface PickupPerson { pickupPersonId: number; fullName: string; relationship: string | null; phoneNumber: string }

export interface Dose {
  medicationRecordId: number;
  elderlyId: number;
  medicationName: string;
  dosage: string;
  instructions: string | null;
  scheduledAt: string;
  status: string;
  statusLabel: string;
  notes: string | null;
}
export interface Incident {
  incidentId: number;
  elderlyId: number;
  elderlyName: string;
  incidentType: string;
  severity: string;
  description: string;
  occurredAt: string;
  reportedByName: string;
  status: string;
  resolutionNotes: string | null;
  resolvedAt?: string | null;
  medicalDecision?: string | null;
  medicalDecisionLabel?: string | null;
  decisionNotes?: string | null;
  hospitalName?: string | null;
  hospitalTransferAt?: string | null;
  hospitalEscort?: string | null;
  photoUrls?: string[];
}
export interface IncidentSupply { supplyTransactionId: number; supplyName: string; unit: string; quantity: number }
export interface AddonCharge { careLogId: number; elderlyName: string; serviceName: string; usedAt: string; amount: number; paymentStatus: string; paidAt: string | null; paymentNote: string | null }
export interface VitalsResult { entry: CareLogEntry; warnings: string[] }

export interface FamilyElderly { elderlyId: number; fullName: string; dateOfBirth?: string; age?: number; relationship: string }
export interface HealthHistory { vitals: CareLogEntry[]; doses: Dose[] }

/** "Ghi nhanh hôm nay": 1 hoạt động trong lịch hôm nay và các cụ cần ghi */
export type TodayActivityElderly = {
  elderlyId: number; fullName: string; allergies: string | null; packageActivityId: number;
  status: ScheduleStatus; checkedIn: boolean; isClosed: boolean; recordedAt: string | null; note: string | null;
};
export type TodayActivity = { startTime: string; endTime: string; activityName: string; careType: string; elderly: TodayActivityElderly[] };
