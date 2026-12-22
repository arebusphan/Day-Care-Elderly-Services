import React, { useState, useEffect } from "react";
import elderlyService from "../../services/elderlyService";
import type { ElderlyProfileDto, CreateElderlyProfileDto } from "../../types/elderly";
import { contentEn } from "../../i18n/contentEn";
import { useLanguage } from "../../i18n/LanguageContext";
import VnDateInput from "../../components/VnDateInput";
import { ELDERLY_MIN_AGE, ELDERLY_MIN_BIRTH_YEAR, elderlyAgeMessage, latestElderlyBirthDate } from "../../lib/elderlyRules";

/** "yyyy-mm-dd" → "dd/mm/yyyy" */
const formatVnDate = (iso?: string | null) => {
  const m = iso ? /^(\d{4})-(\d{2})-(\d{2})/.exec(iso) : null;
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso || "";
};

interface ElderlyProfileViewProps {
  onNavigateToServices?: () => void;
}

export const ElderlyProfileView: React.FC<ElderlyProfileViewProps> = ({ onNavigateToServices }) => {
  const { tr, lang } = useLanguage();
  const REL_EN: Record<string, string> = { "Bố": "Father", "Mẹ": "Mother", "Ông": "Grandfather", "Bà": "Grandmother", "Vợ/Chồng": "Spouse", "Người thân khác": "Other relative" };
  const relLabel = (v?: string | null) => (lang === "en" && v ? REL_EN[v] ?? contentEn(lang, v) : v ?? "");
  const genderLabel = (v?: string | null) => (lang === "en" ? (v === "Nam" ? "Male" : v === "Nữ" ? "Female" : v ?? "") : v ?? "");
  const [elderlyList, setElderlyList] = useState<ElderlyProfileDto[]>([]);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [showModal, setShowModal] = useState<boolean>(false);
  const [isEditMode, setIsEditMode] = useState<boolean>(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<boolean>(false);
  const [alertMessage, setAlertMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Form State tạo mới hoặc chỉnh sửa hồ sơ
  const [formData, setFormData] = useState<CreateElderlyProfileDto>({
    fullName: "",
    dateOfBirth: "",
    gender: "Nam",
    relationship: "Bố",
    emergencyContactName: "",
    emergencyContactPhone: "",
    address: "",
    allergies: "",
    medicalHistory: "",
    medicalNotes: "",
    mobilityStatus: "Normal",
    careNotes: "",
  });

  const [formErrors, setFormErrors] = useState<{ [key: string]: string }>({});

  // Tải danh sách hồ sơ từ Backend khi vào trang
  const fetchElderlyProfiles = async () => {
    setIsLoading(true);
    try {
      const res = await elderlyService.getMyElderlyProfiles();
      if (res.success && res.data) {
        setElderlyList(res.data);
      }
    } catch (err: any) {
      console.error("Lỗi khi tải danh sách hồ sơ người cao tuổi:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchElderlyProfiles();
  }, []);

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (formErrors[name]) {
      setFormErrors((prev) => ({ ...prev, [name]: "" }));
    }
  };

  // Validate form trước khi submit
  const validateForm = () => {
    const errors: { [key: string]: string } = {};

    if (!formData.fullName.trim()) {
      errors.fullName = tr("Vui lòng nhập họ và tên người cao tuổi.","Please enter the elderly person's full name.");
    }
    if (!formData.dateOfBirth) {
      errors.dateOfBirth = tr("Vui lòng chọn ngày sinh.","Please select a date of birth.");
    }
    if (!formData.relationship.trim()) {
      errors.relationship = tr("Vui lòng chọn mối quan hệ.","Please select a relationship.");
    }
    if (!formData.emergencyContactName.trim()) {
      errors.emergencyContactName = tr("Vui lòng nhập tên người liên hệ.","Please enter the contact person's name.");
    }
    if (!formData.emergencyContactPhone.trim()) {
      errors.emergencyContactPhone = tr("Vui lòng nhập số điện thoại người liên hệ.","Please enter the contact phone number.");
    } else if (!/^0\d{9,10}$/.test(formData.emergencyContactPhone.trim())) {
      errors.emergencyContactPhone = tr("Số điện thoại không hợp lệ (gồm 10-11 số bắt đầu từ số 0).","Invalid phone number (10–11 digits starting with 0).");
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Mở modal tạo mới
  const handleOpenCreateModal = () => {
    setIsEditMode(false);
    setFormData({
      fullName: "",
      dateOfBirth: "",
      gender: "Nam",
      relationship: "Bố",
      emergencyContactName: "",
      emergencyContactPhone: "",
      address: "",
      allergies: "",
      medicalHistory: "",
      medicalNotes: "",
      mobilityStatus: "Normal",
      careNotes: "",
    });
    setFormErrors({});
    setShowModal(true);
  };

  // Mở modal chỉnh sửa
  const handleOpenEditModal = () => {
    const current = elderlyList[selectedIndex];
    if (!current) return;

    setIsEditMode(true);
    setFormData({
      fullName: current.fullName || "",
      dateOfBirth: current.dateOfBirth || "",
      gender: current.gender === "Nữ" ? "Nữ" : "Nam",
      relationship: current.relationship || "Bố",
      emergencyContactName: current.emergencyContactName || "",
      emergencyContactPhone: current.emergencyContactPhone || "",
      address: current.address || "",
      allergies: current.allergies || "",
      medicalHistory: current.medicalHistory || "",
      medicalNotes: getCleanMedicalNotes(current.medicalNotes),
      mobilityStatus: current.mobilityStatus === "Support" || current.mobilityStatus === "Cần hỗ trợ" ? "Support" : "Normal",
      careNotes: getCleanCareNotes(current.careNotes),
    });
    setFormErrors({});
    setShowModal(true);
  };

  // Submit Lưu (Tạo mới hoặc Cập nhật)
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    setIsSubmitting(true);
    setAlertMessage(null);

    try {
      if (isEditMode) {
        const current = elderlyList[selectedIndex];
        const res = await elderlyService.updateElderlyProfile(current.elderlyId, formData);
        if (res.success && res.data) {
          setAlertMessage({ type: "success", text: tr("Cập nhật hồ sơ người cao tuổi thành công!","Profile updated successfully!") });
          setElderlyList((prev) =>
            prev.map((item) => (item.elderlyId === current.elderlyId ? res.data! : item))
          );
          setShowModal(false);
        } else {
          setAlertMessage({ type: "error", text: res.message || tr("Cập nhật thất bại.","Update failed.") });
        }
      } else {
        const res = await elderlyService.createElderlyProfile(formData);
        if (res.success && res.data) {
          setAlertMessage({ type: "success", text: tr("Tạo hồ sơ người cao tuổi thành công!","Profile created successfully!") });
          setElderlyList((prev) => [res.data!, ...prev]);
          setSelectedIndex(0);
          setShowModal(false);
        } else {
          setAlertMessage({ type: "error", text: res.message || tr("Tạo hồ sơ thất bại.","Could not create the profile.") });
        }
      }
    } catch (err: any) {
      const errorMsg =
        err.response?.data?.message ||
        (err.response?.data?.errors ? err.response.data.errors.join(", ") : null) ||
        err.message ||
        tr("Lỗi kết nối tới máy chủ khi lưu hồ sơ.","Server connection error while saving the profile.");
      setAlertMessage({ type: "error", text: errorMsg });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Xóa hồ sơ
  const handleDeleteConfirm = async () => {
    const current = elderlyList[selectedIndex];
    if (!current) return;

    setIsSubmitting(true);
    try {
      const res = await elderlyService.deleteElderlyProfile(current.elderlyId);
      if (res.success) {
        setAlertMessage({ type: "success", text: tr(`Đã xóa hồ sơ cụ ${current.fullName} thành công.`,`Profile of ${current.fullName} deleted.`) });
        const updatedList = elderlyList.filter((item) => item.elderlyId !== current.elderlyId);
        setElderlyList(updatedList);
        setSelectedIndex(0);
        setShowDeleteConfirm(false);
      } else {
        setAlertMessage({ type: "error", text: res.message || tr("Xóa hồ sơ thất bại.","Could not delete the profile.") });
      }
    } catch (err: any) {
      const errorMsg =
        err.response?.data?.message || err.message || tr("Lỗi khi xóa hồ sơ người cao tuổi.","Error deleting the profile.");
      setAlertMessage({ type: "error", text: errorMsg });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Lọc bỏ JSON nếu dữ liệu cũ còn lưu JSON
  const getCleanMedicalNotes = (rawNotes?: string) => {
    if (!rawNotes) return "";
    const trimmed = rawNotes.trim();
    if (trimmed.startsWith("{")) {
      try {
        const parsed = JSON.parse(trimmed);
        return parsed.MedicalNotes || "";
      } catch {
        return "";
      }
    }
    return rawNotes;
  };

  const getCleanCareNotes = (rawCare?: string) => {
    if (!rawCare) return "";
    const trimmed = rawCare.trim();
    if (trimmed.startsWith("{")) {
      try {
        const parsed = JSON.parse(trimmed);
        return parsed.CareNotes || "";
      } catch {
        return "";
      }
    }
    return rawCare;
  };

  const current = elderlyList[selectedIndex];
  const displayMedicalNotes = current ? getCleanMedicalNotes(current.medicalNotes) : "";
  const displayCareNotes = current ? getCleanCareNotes(current.careNotes) : "";

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-16 font-sans">
      {/* Thông báo Alert */}
      {alertMessage && (
        <div
          className={`p-4 rounded-xl text-xs font-semibold flex items-center justify-between ${
            alertMessage.type === "success"
              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
              : "bg-rose-50 text-rose-800 border border-rose-200"
          }`}
        >
          <span>{alertMessage.text}</span>
          <button
            onClick={() => setAlertMessage(null)}
            className="text-xs font-bold px-2 py-0.5 hover:opacity-75"
          >
            {tr("Đóng","Close")}
          </button>
        </div>
      )}

      {/* Thanh công cụ: Chọn hồ sơ & Thêm hồ sơ mới */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4.5 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            {tr("Hồ sơ gia đình","Family profiles")} ({elderlyList.length}):
          </span>
          {elderlyList.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto">
              {elderlyList.map((elderly, idx) => (
                <button
                  key={elderly.elderlyId}
                  onClick={() => setSelectedIndex(idx)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                    selectedIndex === idx
                      ? "bg-blue-600 text-white shadow-xs"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {elderly.fullName} ({relLabel(elderly.relationship)})
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          onClick={handleOpenCreateModal}
          className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs transition self-start sm:self-auto"
        >
          {tr("+ Thêm người thân mới","+ Add a relative")}
        </button>
      </div>

      {/* Trạng thái đang tải */}
      {isLoading ? (
        <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center">
          <p className="text-sm font-semibold text-slate-600">{tr("Đang tải dữ liệu hồ sơ...","Loading profile data...")}</p>
        </div>
      ) : elderlyList.length === 0 ? (
        /* Empty State */
        <div className="bg-white p-12 rounded-2xl border-2 border-dashed border-slate-200 text-center space-y-3">
          <h3 className="text-base font-bold text-slate-800">{tr("Chưa có hồ sơ người cao tuổi nào","No elderly profiles yet")}</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {tr("Gia đình chưa tạo hồ sơ cho người thân. Vui lòng bấm vào nút bên dưới để tạo hồ sơ người cao tuổi và đăng ký gói dịch vụ.","No profile has been created for your relative yet. Click the button below to create one and register a service package.")}
          </p>
          <button
            onClick={handleOpenCreateModal}
            className="mt-2 inline-block px-5 py-2.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-sm transition"
          >
            {tr("+ Tạo hồ sơ ngay","+ Create a profile now")}
          </button>
        </div>
      ) : (
        /* ================= KHUNG FORM HỒ SƠ NGƯỜI CAO TUỔI ================= */
        <div className="bg-white rounded-2xl border-2 border-slate-200 shadow-sm overflow-hidden">
          {/* Header của Khung Form */}
          <div className="bg-gradient-to-r from-slate-50 to-blue-50/40 p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700 bg-blue-100/70 px-2.5 py-0.5 rounded-md">
                  {tr("Phiếu tiếp nhận & quản lý hồ sơ","Intake & profile management form")}
                </span>
                <span className="text-xs text-slate-400">
                                          {tr("Mã","ID")}: <b className="text-slate-700">{String(current.elderlyId).slice(0, 8).toUpperCase()}</b>
                </span>
              </div>
              <h2 className="text-2xl font-black text-slate-900 tracking-tight mt-1.5">
                {current.fullName}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {tr("Quan hệ với bạn","Relationship to you")}: <b className="text-slate-800">{relLabel(current.relationship)}</b> | {tr("Trạng thái","Status")}:{" "}
                <span className="text-emerald-700 font-bold">{tr("Đang theo dõi tại viện","Under care at the center")}</span>
              </p>
            </div>

            {/* Các nút thao tác phụ trên form */}
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <button
                onClick={handleOpenEditModal}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl transition shadow-2xs"
              >
                {tr("Chỉnh sửa","Edit")}
              </button>
              <button
                onClick={() => setShowDeleteConfirm(true)}
                className="px-3.5 py-2 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition"
              >
                {tr("Xóa","Delete")}
              </button>
            </div>
          </div>

          {/* Nội dung các trường trong Form */}
          <div className="p-6 sm:p-8 space-y-8 text-xs">
            {/* KHỐI 1: THÔNG TIN CÁ NHÂN */}
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-slate-900 font-bold text-xs uppercase tracking-wider pb-1.5 border-b border-slate-100">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-white text-[10px]">
                  1
                </span>
                <span>{tr("Thông tin cá nhân & nhân khẩu","Personal information")}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 pt-1">
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                  <span className="text-[11px] text-slate-400 font-medium block">{tr("Họ và tên:","Full name:")}</span>
                  <span className="font-bold text-slate-800 text-sm mt-0.5 block">{current.fullName}</span>
                </div>

                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                  <span className="text-[11px] text-slate-400 font-medium block">{tr("Ngày sinh:","Date of birth:")}</span>
                  <span className="font-bold text-slate-800 text-sm mt-0.5 block">
                    {formatVnDate(current.dateOfBirth) || tr("Chưa cập nhật","Not updated")}
                  </span>
                </div>

                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                  <span className="text-[11px] text-slate-400 font-medium block">{tr("Giới tính:","Gender:")}</span>
                  <span className="font-bold text-slate-800 text-sm mt-0.5 block">{genderLabel(current.gender) || tr("Không rõ","Unknown")}</span>
                </div>

                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                  <span className="text-[11px] text-slate-400 font-medium block">{tr("Mối quan hệ:","Relationship:")}</span>
                  <span className="font-bold text-blue-700 text-sm mt-0.5 block">{current.relationship}</span>
                </div>

                <div className="sm:col-span-2 md:col-span-4 bg-slate-50 p-3 rounded-xl border border-slate-200/80">
                  <span className="text-[11px] text-slate-400 font-medium block">{tr("Địa chỉ thường trú:","Permanent address:")}</span>
                  <span className="font-semibold text-slate-800 mt-0.5 block">
                    {current.address || tr("Chưa cập nhật địa chỉ","Address not updated")}
                  </span>
                </div>
              </div>
            </div>

            {/* KHỐI 2: THÔNG TIN NGƯỜI LIÊN HỆ KHẨN CẤP */}
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-slate-900 font-bold text-xs uppercase tracking-wider pb-1.5 border-b border-slate-100">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-white text-[10px]">
                  2
                </span>
                <span>{tr("Thông tin người liên hệ khẩn cấp","Emergency contact")}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80">
                  <span className="text-[11px] text-slate-400 font-medium block">{tr("Họ tên người liên hệ:","Contact name:")}</span>
                  <span className="font-bold text-slate-800 text-sm mt-0.5 block">
                    {current.emergencyContactName}
                  </span>
                </div>

                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80">
                  <span className="text-[11px] text-slate-400 font-medium block">{tr("Số điện thoại liên hệ:","Contact phone:")}</span>
                  <span className="font-bold text-emerald-700 text-sm mt-0.5 block">
                    {current.emergencyContactPhone}
                  </span>
                </div>
              </div>
            </div>

            {/* KHỐI 3: THÔNG TIN SỨC KHỎE & BỆNH LÝ */}
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-slate-900 font-bold text-xs uppercase tracking-wider pb-1.5 border-b border-slate-100">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-white text-[10px]">
                  3
                </span>
                <span>{tr("Thông tin sức khỏe & tiền sử bệnh","Health information & medical history")}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="p-3.5 bg-rose-50/70 border border-rose-200/90 rounded-xl space-y-1">
                  <span className="text-[11px] font-bold uppercase text-rose-700 block">
                    {tr("Tình trạng dị ứng (Thức ăn / Thuốc / Môi trường):","Allergies (food / medication / environment):")}
                  </span>
                  <p className="font-semibold text-rose-900 leading-relaxed">
                    {current.allergies ? current.allergies : tr("Không ghi nhận dị ứng đặc biệt","No special allergies recorded")}
                  </p>
                </div>

                <div className="p-3.5 bg-amber-50/70 border border-amber-200/90 rounded-xl space-y-1">
                  <span className="text-[11px] font-bold uppercase text-amber-800 block">
                    {tr("Tiền sử bệnh lý (Huyết áp, tim mạch, tiểu đường...):","Medical history (blood pressure, heart, diabetes...):")}
                  </span>
                  <p className="font-semibold text-amber-950 leading-relaxed">
                    {current.medicalHistory ? current.medicalHistory : tr("Chưa có tiền sử bệnh lý ghi nhận","No medical history recorded")}
                  </p>
                </div>

                <div className="sm:col-span-2 p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl space-y-1">
                  <span className="text-[11px] font-bold text-slate-500 block">
                    {tr("Ghi chú sức khỏe khác:","Other health notes:")}
                  </span>
                  <p className="font-medium text-slate-700 leading-relaxed">
                    {displayMedicalNotes ? displayMedicalNotes : tr("Không có ghi chú y tế bổ sung.","No additional medical notes.")}
                  </p>
                </div>
              </div>
            </div>

            {/* KHỐI 4: THÔNG TIN CHĂM SÓC & VẬN ĐỘNG */}
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-slate-900 font-bold text-xs uppercase tracking-wider pb-1.5 border-b border-slate-100">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-white text-[10px]">
                  4
                </span>
                <span>{tr("Khả năng vận động & yêu cầu chăm sóc","Mobility & care requirements")}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                  <span className="text-[11px] text-slate-400 font-bold uppercase tracking-wider block">
                    {tr("Khả năng di chuyển:","Mobility:")}
                  </span>
                  <span
                    className={`inline-block px-3 py-1 rounded-full font-bold text-xs ${
                      current.mobilityStatus === "Support" || current.mobilityStatus === "Cần hỗ trợ"
                        ? "bg-amber-100 text-amber-800 border border-amber-300"
                        : "bg-emerald-100 text-emerald-800 border border-emerald-300"
                    }`}
                  >
                    {current.mobilityStatus === "Support" || current.mobilityStatus === "Cần hỗ trợ" ? "Support" : "Normal"}
                  </span>
                  <p className="text-[11px] text-slate-500 leading-snug">
                    {current.mobilityStatus === "Support" || current.mobilityStatus === "Cần hỗ trợ"
                      ? tr("Cần điều dưỡng hỗ trợ di chuyển, sinh hoạt hoặc lên xuống giường.","Needs a nurse to assist with moving, daily activities or getting in and out of bed.")
                      : tr("Người cao tuổi có thể tự đi lại bình thường trong sinh hoạt hàng ngày.","The person can move around independently in daily life.")}
                  </p>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                  <span className="text-[11px] text-slate-400 font-bold uppercase tracking-wider block">
                    {tr("Ghi chú chăm sóc đặc biệt:","Special care notes:")}
                  </span>
                  <p className="font-medium text-slate-700 leading-relaxed">
                    {displayCareNotes ? displayCareNotes : tr("Không có yêu cầu chăm sóc đặc biệt.","No special care requirements.")}
                  </p>
                </div>
              </div>
            </div>

            {/* ================= NÚT ĐĂNG KÝ GÓI DỊCH VỤ NỔI BẬT DƯỚI CÙNG ================= */}
            <div className="pt-6 border-t-2 border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-blue-50/60 to-indigo-50/60 p-5 rounded-2xl border border-blue-100">
              <div>
                <span className="text-xs font-bold text-slate-900 block">
                  {tr("Chăm Sóc Ban Ngày & Nghỉ Ngơi Cho Cụ","Daytime Care & Rest for")} {current.fullName}
                </span>
                <span className="text-[11px] text-slate-500">
                  {tr("Lựa chọn gói bán trú dinh dưỡng, theo dõi y tế và chọn loại giường nghỉ trưa phù hợp (Giường thường 4-6 người hoặc Giường VIP 1-2 người)","Choose a nutrition day-care package, medical monitoring and a suitable nap bed (standard bed for 4–6 people or VIP bed for 1–2 people)")}
                </span>
              </div>

              <button
                type="button"
                onClick={onNavigateToServices}
                className="px-6 py-3.5 text-xs font-bold uppercase tracking-wider text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-md shadow-blue-500/20 transition cursor-pointer whitespace-nowrap self-stretch sm:self-auto text-center"
              >
                {tr("Đăng ký gói dịch vụ cho cụ","Register a service package")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL TẠO MỚI / CHỈNH SỬA ================= */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 my-8 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {isEditMode ? tr("Chỉnh sửa hồ sơ người cao tuổi","Edit elderly profile") : tr("Tạo hồ sơ người cao tuổi mới","Create a new elderly profile")}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isEditMode
                    ? tr("Cập nhật lại thông tin cá nhân, sức khỏe hoặc chăm sóc","Update personal, health or care information")
                    : tr("Điền thông tin cá nhân, sức khỏe và chăm sóc để trung tâm lưu trữ hồ sơ","Fill in personal, health and care information so the center can keep the profile")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold text-lg px-2"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-6 max-h-[75vh] overflow-y-auto text-xs">
              {/* PHẦN 1 */}
              <div className="space-y-4">
                <div className="font-bold text-slate-800 uppercase tracking-wider text-[11px] pb-1 border-b border-slate-100">
                  {tr("Phần 1: Thông tin cá nhân","Part 1: Personal information")}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      {tr("Họ và tên người cao tuổi","Elderly person's full name")} <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      name="fullName"
                      value={formData.fullName}
                      onChange={handleInputChange}
                      placeholder={tr("Nhập họ và tên cụ...","Enter full name...")}
                      className={`w-full px-3 py-2 border rounded-lg text-xs outline-none transition ${
                        formErrors.fullName ? "border-rose-400 bg-rose-50/30" : "border-slate-300 focus:border-blue-500"
                      }`}
                    />
                    {formErrors.fullName && <p className="text-rose-500 text-[11px] mt-1">{formErrors.fullName}</p>}
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {tr("Ngày sinh","Date of birth")} <span className="text-rose-500">*</span>
                    </label>
                    {/* Lịch kiểu VN: luôn hiện dd/mm/yyyy, không phụ thuộc ngôn ngữ trình duyệt */}
                    <VnDateInput
                      id="dateOfBirth"
                      value={formData.dateOfBirth}
                      invalid={!!formErrors.dateOfBirth}
                      max={latestElderlyBirthDate()}
                      minYear={ELDERLY_MIN_BIRTH_YEAR}
                      maxMessage={lang === "en" ? `The person must be ${ELDERLY_MIN_AGE} or older (born on or before ${latestElderlyBirthDate().toLocaleDateString("en-GB")}).` : elderlyAgeMessage()}
                      onChange={(iso) => {
                        setFormData((prev) => ({ ...prev, dateOfBirth: iso }));
                        if (formErrors.dateOfBirth) setFormErrors((prev) => ({ ...prev, dateOfBirth: "" }));
                      }}
                    />
                    {formErrors.dateOfBirth && <p className="text-rose-500 text-[11px] mt-1">{formErrors.dateOfBirth}</p>}
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {tr("Giới tính","Gender")} <span className="text-rose-500">*</span>
                    </label>
                    <div className="flex items-center gap-4 pt-1.5">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          name="gender"
                          value="Nam"
                          checked={formData.gender === "Nam"}
                          onChange={handleInputChange}
                        />
                        <span>{tr("Nam","Male")}</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          name="gender"
                          value="Nữ"
                          checked={formData.gender === "Nữ"}
                          onChange={handleInputChange}
                        />
                        <span>{tr("Nữ","Female")}</span>
                      </label>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {tr("Mối quan hệ với bạn","Relationship to you")} <span className="text-rose-500">*</span>
                    </label>
                    <select
                      name="relationship"
                      value={formData.relationship}
                      onChange={handleInputChange}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs outline-none focus:border-blue-500"
                    >
                      <option value="Bố">{tr("Bố ruột","Father")}</option>
                      <option value="Mẹ">{tr("Mẹ ruột","Mother")}</option>
                      <option value="Ông">{tr("Ông nội / Ông ngoại","Grandfather")}</option>
                      <option value="Bà">{tr("Bà nội / Bà ngoại","Grandmother")}</option>
                      <option value="Vợ/Chồng">{tr("Vợ / Chồng","Spouse")}</option>
                      <option value="Người thân khác">{tr("Người thân khác","Other relative")}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">{tr("Địa chỉ thường trú","Permanent address")}</label>
                    <input
                      type="text"
                      name="address"
                      value={formData.address || ""}
                      onChange={handleInputChange}
                      placeholder={tr("Số nhà, tên đường, quận/huyện...","House no., street, district...")}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {tr("Họ tên người liên hệ","Contact name")} <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      name="emergencyContactName"
                      value={formData.emergencyContactName}
                      onChange={handleInputChange}
                      placeholder={tr("Tên người nhà liên hệ khẩn cấp...","Emergency contact name...")}
                      className={`w-full px-3 py-2 border rounded-lg text-xs outline-none transition ${
                        formErrors.emergencyContactName ? "border-rose-400 bg-rose-50/30" : "border-slate-300 focus:border-blue-500"
                      }`}
                    />
                    {formErrors.emergencyContactName && (
                      <p className="text-rose-500 text-[11px] mt-1">{formErrors.emergencyContactName}</p>
                    )}
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {tr("SĐT người liên hệ","Contact phone")} <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="tel"
                      name="emergencyContactPhone"
                      value={formData.emergencyContactPhone}
                      onChange={handleInputChange}
                      placeholder={tr("Ví dụ: 0912345678","E.g. 0912345678")}
                      className={`w-full px-3 py-2 border rounded-lg text-xs outline-none transition ${
                        formErrors.emergencyContactPhone ? "border-rose-400 bg-rose-50/30" : "border-slate-300 focus:border-blue-500"
                      }`}
                    />
                    {formErrors.emergencyContactPhone && (
                      <p className="text-rose-500 text-[11px] mt-1">{formErrors.emergencyContactPhone}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* PHẦN 2 */}
              <div className="space-y-4 pt-3 border-t border-slate-200">
                <div className="font-bold text-slate-800 uppercase tracking-wider text-[11px] pb-1 border-b border-slate-100">
                  {tr("Phần 2: Thông tin sức khỏe","Part 2: Health information")}
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {tr("Tình trạng dị ứng (Thức ăn, thuốc, thời tiết)","Allergies (food, medication, weather)")}
                    </label>
                    <input
                      type="text"
                      name="allergies"
                      value={formData.allergies || ""}
                      onChange={handleInputChange}
                      placeholder={tr("Ví dụ: Dị ứng tôm cua, kháng sinh...","E.g. shellfish, antibiotics...")}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {tr("Tiền sử bệnh lý (Huyết áp, tiểu đường, tim mạch, khớp...)","Medical history (blood pressure, diabetes, heart, joints...)")}
                    </label>
                    <input
                      type="text"
                      name="medicalHistory"
                      value={formData.medicalHistory || ""}
                      onChange={handleInputChange}
                      placeholder={tr("Ví dụ: Tăng huyết áp, Đau dạ dày...","E.g. hypertension, stomach pain...")}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {tr("Ghi chú sức khỏe khác","Other health notes")}
                    </label>
                    <textarea
                      name="medicalNotes"
                      rows={2}
                      value={formData.medicalNotes || ""}
                      onChange={handleInputChange}
                      placeholder={tr("Ghi chú thêm về sức khỏe của cụ...","Additional health notes...")}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>

              {/* PHẦN 3 */}
              <div className="space-y-4 pt-3 border-t border-slate-200">
                <div className="font-bold text-slate-800 uppercase tracking-wider text-[11px] pb-1 border-b border-slate-100">
                  {tr("Phần 3: Thông tin chăm sóc & vận động","Part 3: Care & mobility information")}
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">
                      {tr("Khả năng di chuyển","Mobility")} <span className="text-rose-500">*</span>
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label
                        className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition ${
                          formData.mobilityStatus === "Normal" || formData.mobilityStatus === "Bình thường"
                            ? "border-blue-500 bg-blue-50/40 text-blue-900"
                            : "border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700"
                        }`}
                      >
                        <input
                          type="radio"
                          name="mobilityStatus"
                          value="Normal"
                          checked={formData.mobilityStatus === "Normal" || formData.mobilityStatus === "Bình thường"}
                          onChange={handleInputChange}
                          className="mt-0.5"
                        />
                        <div>
                          <span className="font-bold block">{tr("Bình thường","Normal")}</span>
                          <span className="text-[11px] text-slate-500">
                            {tr("Cụ có thể tự đi lại, tự vận động trong sinh hoạt","Can walk and move independently in daily life")}
                          </span>
                        </div>
                      </label>

                      <label
                        className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition ${
                          formData.mobilityStatus === "Support" || formData.mobilityStatus === "Cần hỗ trợ"
                            ? "border-amber-500 bg-amber-50/40 text-amber-900"
                            : "border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700"
                        }`}
                      >
                        <input
                          type="radio"
                          name="mobilityStatus"
                          value="Support"
                          checked={formData.mobilityStatus === "Support" || formData.mobilityStatus === "Cần hỗ trợ"}
                          onChange={handleInputChange}
                          className="mt-0.5"
                        />
                        <div>
                          <span className="font-bold block">{tr("Cần hỗ trợ","Needs support")}</span>
                          <span className="text-[11px] text-slate-500">
                            {tr("Cần gậy chống, xe lăn hoặc người dìu đỡ","Needs a cane, wheelchair or someone to assist")}
                          </span>
                        </div>
                      </label>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {tr("Ghi chú chăm sóc","Care notes")}
                    </label>
                    <textarea
                      name="careNotes"
                      rows={2}
                      value={formData.careNotes || ""}
                      onChange={handleInputChange}
                      placeholder={tr("Ví dụ: Cần nhắc nhở uống nước, chế độ ăn mềm...","E.g. needs reminders to drink water, soft diet...")}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>

              {/* Modal Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  disabled={isSubmitting}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
                >
                  {tr("Hủy bỏ","Cancel")}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-xl shadow-sm transition"
                >
                  {isSubmitting
                    ? tr("Đang lưu...","Saving...")
                    : isEditMode
                    ? tr("Cập nhật hồ sơ","Update profile")
                    : tr("Lưu hồ sơ người thân","Save relative profile")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL XÁC NHẬN XÓA ================= */}
      {showDeleteConfirm && current && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">{tr("Xác nhận xóa hồ sơ","Confirm profile deletion")}</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {lang === "en" ? <>Are you sure you want to delete the profile of <span className="font-bold text-slate-900">{current.fullName}</span>? This will hide the profile from your list.</> : <>Bạn có chắc chắn muốn xóa hồ sơ của cụ <span className="font-bold text-slate-900">{current.fullName}</span> không? Thao tác này sẽ ẩn hồ sơ người thân khỏi danh sách theo dõi của bạn.</>}
            </p>
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                disabled={isSubmitting}
                className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
              >
                {tr("Hủy","Cancel")}
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                disabled={isSubmitting}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition"
              >
                {isSubmitting ? tr("Đang xóa...","Deleting...") : tr("Xác nhận xóa","Confirm delete")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ElderlyProfileView;
