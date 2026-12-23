import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  Banknote, BarChart3, Bus, CalendarCheck, CalendarDays, ClipboardCheck, FileText, History, House,
  LayoutDashboard, ListChecks, Maximize, MessageSquare, Package, RefreshCw, Siren, Star, Sun, UserCheck, Users2,
  Menu,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import NotificationBell from "../../components/NotificationBell";
import AccountMenu from "../../components/AccountMenu";
import CenterFeedbackView from "./CenterFeedbackView";
import CenterShuttleView from "./CenterShuttleView";
import PackageScheduleView from "./PackageScheduleView";
import ShiftCalendarView from "./ShiftCalendarView";
import CenterStaffView from "./CenterStaffView";
import DailyPlanningWizard from "./DailyPlanningWizard";
import CenterElderlyView from "./CenterElderlyView";
import CenterPlanHistoryView from "./CenterPlanHistoryView";
import IncidentReportsView from "./IncidentReportsView";
import MedicalSuppliesView from "./MedicalSuppliesView";
import CenterAttendanceView from "./CenterAttendanceView";
import CenterOverviewView from "./CenterOverviewView";
import CenterReportsView from "./CenterReportsView";
import MessagesView from "../../components/MessagesView";
import StaffRequestsView from "./StaffRequestsView";
import StaffCoverView from "../staff/StaffCoverView";
import CenterRefundsView from "./CenterRefundsView";
import CenterFinanceReportView from "./CenterFinanceReportView";
import { LanguageProvider, useLanguage } from "../../i18n/LanguageContext";
import LanguageSwitcher from "../../i18n/LanguageSwitcher";
import "../family/family-shell.css";
import "../staff/staff-shell.css";

type NavItem = { id: string; icon: LucideIcon; vi: string; en: string };
type NavGroup = { vi: string; en: string; items: NavItem[] };

/** Nhóm menu giống FAP; các id giữ nguyên để không đổi logic chuyển tab bên dưới */
const NAV: NavGroup[] = [
  { vi: "TỔNG QUAN", en: "OVERVIEW", items: [
    { id: "overview", icon: LayoutDashboard, vi: "Tổng quan", en: "Overview" },
  ] },
  { vi: "KẾ HOẠCH & PHÂN CA", en: "PLANNING & SHIFTS", items: [
    { id: "daily-planning", icon: CalendarCheck, vi: "Lập kế hoạch ngày mai", en: "Plan tomorrow" },
    { id: "shift-assignment", icon: CalendarDays, vi: "Lịch phân ca & nhóm chăm sóc", en: "Shifts & care groups" },
    { id: "plan-history", icon: History, vi: "Lịch sử kế hoạch & phân công", en: "Plan & assignment history" },
    { id: "package-schedules", icon: ListChecks, vi: "Lịch hoạt động theo gói", en: "Package activity schedules" },
  ] },
  { vi: "NHÂN SỰ", en: "STAFF", items: [
    { id: "staff-list", icon: UserCheck, vi: "Quản lý nhân viên", en: "Staff management" },
    { id: "staff-requests", icon: FileText, vi: "Duyệt đơn nghỉ / đổi ca", en: "Leave / shift-swap requests" },
    { id: "staff-cover", icon: FileText, vi: "Nghỉ đột xuất", en: "Sudden absence" },
  ] },
  { vi: "NGƯỜI CAO TUỔI", en: "ELDERLY", items: [
    { id: "elderly-list", icon: Users2, vi: "Danh sách người cao tuổi", en: "Elderly list" },
    { id: "attendance", icon: ClipboardCheck, vi: "Điểm danh", en: "Attendance" },
    { id: "shuttle", icon: Bus, vi: "Đưa đón", en: "Shuttle" },
  ] },
  { vi: "Y TẾ & AN TOÀN", en: "HEALTH & SAFETY", items: [
    { id: "incidents", icon: Siren, vi: "Báo cáo sự cố", en: "Incident reports" },
    { id: "supplies", icon: Package, vi: "Vật tư y tế", en: "Medical supplies" },
  ] },
  { vi: "LIÊN LẠC & PHẢN HỒI", en: "COMMUNICATION & FEEDBACK", items: [
    { id: "messages", icon: MessageSquare, vi: "Tin nhắn", en: "Messages" },
    { id: "feedback", icon: Star, vi: "Đánh giá từ gia đình", en: "Family feedback" },
  ] },
  { vi: "TÀI CHÍNH & BÁO CÁO", en: "FINANCE & REPORTS", items: [
    { id: "refunds", icon: RefreshCw, vi: "Hoàn tiền", en: "Refunds" },
    { id: "reports", icon: BarChart3, vi: "Báo cáo", en: "Reports" },
    { id: "finance-report", icon: Banknote, vi: "Báo cáo tài chính", en: "Financial report" },
  ] },
];
const ALL_ITEMS: NavItem[] = NAV.flatMap((g) => g.items);

const CenterDashboardInner: React.FC = () => {
  const { tr, lang } = useLanguage();
  const [activeTab, setActiveTab] = useState<string>("overview");
  const [menuOpen, setMenuOpen] = useState(false);
  const [calendarTargetDate, setCalendarTargetDate] = useState<string | undefined>(undefined);

  const handleViewDateInCalendar = (date: string) => {
    setCalendarTargetDate(date);
    setActiveTab("shift-assignment");
  };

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
          <span><strong>DayCare</strong><small>{tr("QUẢN LÝ TRUNG TÂM", "CENTER MANAGEMENT")}</small></span>
        </Link>
        <nav className="fh-nav">
          {NAV.map((g) => (
            <div key={g.vi}>
              <div className="fh-grp">{lang === "en" ? g.en : g.vi}</div>
              {g.items.map((n) => {
                const Icon = n.icon;
                return (
                  <button key={n.id} className={`fh-it${activeTab === n.id ? " on" : ""}`} onClick={() => { setActiveTab(n.id); setMenuOpen(false); }}>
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
          <div className="fh-title">{activeTab === "overview" ? tr("Tổng quan hôm nay", "Today's overview") : lang === "en" ? activeItem.en : activeItem.vi}</div>
          <div>
            {activeTab === "overview" ? (
              <CenterOverviewView onNavigate={setActiveTab} />
            ) : activeTab === "staff-cover" ? (
              <StaffCoverView />
            ) : activeTab === "staff-requests" ? (
              <StaffRequestsView />
            ) : activeTab === "messages" ? (
              <MessagesView mode="center" />
            ) : activeTab === "reports" ? (
              <CenterReportsView />
            ) : activeTab === "finance-report" ? (
              <CenterFinanceReportView />
            ) : activeTab === "daily-planning" ? (
              <DailyPlanningWizard />
            ) : activeTab === "shift-assignment" ? (
              <ShiftCalendarView initialDate={calendarTargetDate} onGoToPlanning={() => setActiveTab("daily-planning")} />
            ) : activeTab === "plan-history" ? (
              <CenterPlanHistoryView onViewPlanDate={handleViewDateInCalendar} />
            ) : activeTab === "staff-list" ? (
              <CenterStaffView />
            ) : activeTab === "elderly-list" ? (
              <CenterElderlyView />
            ) : activeTab === "attendance" ? (
              <CenterAttendanceView />
            ) : activeTab === "incidents" ? (
              <IncidentReportsView />
            ) : activeTab === "supplies" ? (
              <MedicalSuppliesView />
            ) : activeTab === "package-schedules" ? (
              <PackageScheduleView />
            ) : activeTab === "feedback" ? (
              <CenterFeedbackView />
            ) : activeTab === "shuttle" ? (
              <CenterShuttleView />
            ) : activeTab === "refunds" ? (
              <CenterRefundsView />
            ) : null}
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

export const CenterDashboard: React.FC = () => (
  <LanguageProvider>
    <CenterDashboardInner />
  </LanguageProvider>
);

export default CenterDashboard;
