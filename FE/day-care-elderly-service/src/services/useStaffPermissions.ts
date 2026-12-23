import { useEffect, useState } from "react";
import api from "./api";

export interface StaffPermissions {
  isHeadDoctor: boolean;
  isHeadNurse: boolean;
  canManageMedicationPlans: boolean;
  canDeleteIncident: boolean;
}

/** null = chưa tải, hoặc tài khoản không phải Staff/Admin (BE vẫn kiểm tra quyền). */
export function useStaffPermissions() {
  const [permissions, setPermissions] = useState<StaffPermissions | null>(null);
  useEffect(() => {
    api
      .get("/api/staff/permissions")
      .then((res) => setPermissions(res.data?.data ?? null))
      .catch(() => setPermissions(null));
  }, []);
  return permissions;
}
