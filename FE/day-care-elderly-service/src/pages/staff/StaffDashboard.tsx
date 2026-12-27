import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  CalendarCheck, CalendarDays, History, House, LayoutDashboard, Maximize, MessageCircle, NotebookPen, ListChecks,
  Package, Pill, Receipt, Siren, Sun, Users,
  Menu, UserRoundX,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import NotificationBell from "../../components/NotificationBell";
import AccountMenu from "../../components/AccountMenu";
import AssignedElderlyView from "./AssignedElderlyView";
import CareLogView from "./CareLogView";
import QuickLogView from "./QuickLogView";
import type { VitalsRequest } from "./carelog/shared";
import AdditionalServicesView from "./AdditionalServicesView";
import AttendanceView from "./AttendanceView";
import MedicationPlanView from "./MedicationPlanView";
import MedicationDoseHistoryView from "./MedicationDoseHistoryView";
import StaffOverviewView from "./StaffOverviewView";
import MessagesView from "../../components/MessagesView";
import MyScheduleView from "./MyScheduleView";
import StaffCoverView from "./StaffCoverView";
import IncidentReportsView from "../center/IncidentReportsView";
import MedicalSuppliesView from "../center/MedicalSuppliesView";
import { LanguageProvider, useLanguage } from "../../i18n/LanguageContext";
import LanguageSwitcher from "../../i18n/LanguageSwitcher";
import "../family/family-shell.css";
import "./staff-shell.css";

type NavItem = { id: string; icon: LucideIcon; vi: string; en: string };
type NavGroup = { vi: string; en: string; items: NavItem[] };

/** Nhóm menu giống FAP; các id giữ nguyên để không đổi logic chuyển tab bên dưới */
const NAV: NavGroup[] = [
  { vi: "TỔNG QUAN", en: "OVERVIEW", items: [
    { id: "overview", icon: LayoutDashboard, vi: "Tổng quan ca trực", en: "Shift overview" },
  ] },
  { vi: "NGƯỜI CAO TUỔI", en: "ELDERLY", items: [
    { id: "assigned_elderly", icon: Users, vi: "Danh sách người cao tuổi", en: "Elderly list" },
    { id: "attendance", icon: CalendarCheck, vi: "Điểm danh", en: "Attendance" },
  ] },
  { vi: "CHĂM SÓC HẰNG NGÀY", en: "DAILY CARE", items: [
    { id: "quick_log", icon: ListChecks, vi: "Ghi nhanh hôm nay", en: "Quick log" },
    { id: "carelog", icon: NotebookPen, vi: "Nhật ký chăm sóc", en: "Care log" },
    { id: "medication", icon: Pill, vi: "Kế hoạch thuốc", en: "Medication plan" },
    { id: "dose_history", icon: History, vi: "Lịch sử cho uống", en: "Dose history" },
    { id: "incidents", icon: Siren, vi: "Báo cáo sự cố", en: "Incident reports" },
    { id: "medical_supplies", icon: Package, vi: "Vật tư y tế", en: "Medical supplies" },
  ] },
  { vi: "DỊCH VỤ", en: "SERVICES", items: [
    { id: "additional_services", icon: Receipt, vi: "Dịch vụ bổ sung & thanh toán", en: "Add-on services & payment" },
  ] },
  { vi: "LIÊN LẠC", en: "COMMUNICATION", items: [
    { id: "messages", icon: MessageCircle, vi: "Tin nhắn", en: "Messages" },
  ] },
  { vi: "CÁ NHÂN", en: "PERSONAL", items: [
    { id: "my_schedule", icon: CalendarDays, vi: "Lịch & đơn nghỉ", en: "Schedule & leave" },
    { id: "cover", icon: UserRoundX, vi: "Nghỉ đột xuất", en: "Sudden absence" },
  ] },
];
const ALL_ITEMS: NavItem[] = NAV.flatMap((g) => g.items);

const StaffDashboardInner: React.FC = () => {
  const { tr, lang } = useLanguage();
  const [activeTab, setActiveTab] = useState<string>("overview");
  const [menuOpen, setMenuOpen] = useState(false);
  /** Bấm "Đo" ở Ghi nhanh: mở Nhật ký đúng cụ, đúng form chỉ số */
  const [vitalsRequest, setVitalsRequest] = useState<VitalsRequest | null>(null);

  const activeItem = ALL_ITEMS.find((item) => item.id === activeTab) || ALL_ITEMS[0];
  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen();
  };

  return (
    <div className="fh-shell font-sans">
      {menuOpen && <div className="fh-scrim" onClick={() => setMenuOpen(false)} />}
      <aside className={`fh-aside${menuOpen ? " open" : ""}`}>
        <Link to="/" className="fh-logo">
          <i><Sun size={20} /></i>
          <span><strong>DayCare</strong><small>{tr("KHÔNG GIAN NHÂN VIÊN", "STAFF WORKSPACE")}</small></span>
        </Link>
        <nav className="fh-nav">
          {NAV.map((g) => (
            <div key={g.vi}>
              <div className="fh-grp">{lang === "en" ? g.en : g.vi}</div>
              {g.items.map((n) => {
                const Icon = n.icon;
                return (
                  <button key={n.id} className={`fh-it${activeTab === n.id ? " on" : ""}`} onClick={() => { setVitalsRequest(null); setActiveTab(n.id); setMenuOpen(false); }}>
                    <span className="fh-t"><Icon size={16} /></span><b>{lang === "en" ? n.en : n.vi}</b>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="fh-aside-foot">
          <Link to="/" className="fh-it"><span className="fh-t"><House size={16} /></span><b>{tr("Về trang chủ website", "Back to website")}</b></Link>
        </div>
      </aside>

      <main className="fh-main">
        <header className="fh-header">
          <button className="fh-ib fh-burger" aria-label="Menu" onClick={() => setMenuOpen(true)}><Menu size={20} /></button>
          <div className="fh-sp" />
          <LanguageSwitcher />
          <NotificationBell />
          <button className="fh-ib" title={tr("Toàn màn hình", "Fullscreen")} onClick={toggleFullscreen}><Maximize size={20} /></button>
          <AccountMenu />
        </header>

        <div className="fh-wrap">
          <div className="fh-title">{lang === "en" ? activeItem.en : activeItem.vi}</div>
          <div>
            {activeTab === "overview" ? (
              <StaffOverviewView onNavigate={setActiveTab} />
            ) : activeTab === "assigned_elderly" ? (
              <AssignedElderlyView />
            ) : activeTab === "carelog" ? (
              <CareLogView onNavigate={setActiveTab} vitalsRequest={vitalsRequest} />
            ) : activeTab === "quick_log" ? (
              <QuickLogView onVitals={(request) => { setVitalsRequest(request); setActiveTab("carelog"); }} />
            ) : activeTab === "additional_services" ? (
              <AdditionalServicesView />
            ) : activeTab === "incidents" ? (
              <IncidentReportsView />
            ) : activeTab === "medical_supplies" ? (
              <MedicalSuppliesView />
            ) : activeTab === "my_schedule" ? (
              <MyScheduleView />
            ) : activeTab === "cover" ? (
              <StaffCoverView />
            ) : activeTab === "messages" ? (
              <MessagesView mode="center" />
            ) : activeTab === "medication" ? (
              <MedicationPlanView />
            ) : activeTab === "dose_history" ? (
              <MedicationDoseHistoryView />
            ) : activeTab === "attendance" ? (
              <AttendanceView />
            ) : (
              <div className="w-full h-full min-h-[300px] border-2 border-dashed border-slate-300 rounded-xl bg-white/50" />
            )}
          </div>
        </div>
        <footer className="fh-foot">
          <span>{tr("Bản quyền © 2026 DayCare – Chăm sóc người cao tuổi ban ngày.", "Copyright © 2026 DayCare – Daytime care for the elderly.")}</span>
          <span>{tr("Phiên bản", "Version")}: 1.0.0</span>
        </footer>
      </main>
    </div>
  );
};

export const StaffDashboard: React.FC = () => (
  <LanguageProvider>
    <StaffDashboardInner />
  </LanguageProvider>
);

export default StaffDashboard;
