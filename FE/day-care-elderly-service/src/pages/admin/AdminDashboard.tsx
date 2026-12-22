import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  ChartColumn, DoorOpen, History, HeartHandshake, House, LayoutDashboard, ListChecks, Maximize, Package, Receipt,
  Settings, Sun, UserCheck, Users,
  Menu,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import NotificationBell from "../../components/NotificationBell";
import AccountMenu from "../../components/AccountMenu";
import UserManagementView from "./UserManagementView";
import CenterStaffView from "../center/CenterStaffView";
import PackageScheduleView from "../center/PackageScheduleView";
import MedicationDoseHistoryView from "../staff/MedicationDoseHistoryView";
import { LanguageProvider, useLanguage } from "../../i18n/LanguageContext";
import LanguageSwitcher from "../../i18n/LanguageSwitcher";
import "../family/family-shell.css";
import "../staff/staff-shell.css";

type NavItem = { id: string; icon: LucideIcon; vi: string; en: string; soon?: boolean };
type NavGroup = { vi: string; en: string; items: NavItem[] };

/** Nhóm menu giống FAP; id giữ nguyên. Đã có API: Người dùng, Nhân viên, Lịch trực & hoạt động, Lịch sử cho uống; các mục còn lại là giữ chỗ ("soon"). */
const NAV: NavGroup[] = [
  { vi: "TỔNG QUAN", en: "OVERVIEW", items: [
    { id: "overview", icon: LayoutDashboard, vi: "Tổng quan hệ thống", en: "System overview", soon: true },
  ] },
  { vi: "NGƯỜI DÙNG & NHÂN SỰ", en: "USERS & STAFF", items: [
    { id: "users", icon: Users, vi: "Quản lý người dùng", en: "User management" },
    { id: "staff", icon: UserCheck, vi: "Quản lý nhân viên", en: "Staff management" },
  ] },
  { vi: "HỒ SƠ & DỊCH VỤ", en: "PROFILES & SERVICES", items: [
    { id: "elderly", icon: HeartHandshake, vi: "Hồ sơ người cao tuổi", en: "Elderly profiles", soon: true },
    { id: "services", icon: Package, vi: "Gói dịch vụ", en: "Service packages", soon: true },
    { id: "rooms", icon: DoorOpen, vi: "Phòng & khu chức năng", en: "Rooms & zones", soon: true },
    { id: "schedules", icon: ListChecks, vi: "Lịch trực & hoạt động", en: "Duty & activity schedules" },
  ] },
  { vi: "Y TẾ", en: "HEALTH", items: [
    { id: "dose_history", icon: History, vi: "Lịch sử cho uống", en: "Dose history" },
  ] },
  { vi: "TÀI CHÍNH & BÁO CÁO", en: "FINANCE & REPORTS", items: [
    { id: "billing", icon: Receipt, vi: "Quản lý hóa đơn", en: "Invoice management", soon: true },
    { id: "reports", icon: ChartColumn, vi: "Báo cáo & thống kê", en: "Reports & statistics", soon: true },
  ] },
  { vi: "HỆ THỐNG", en: "SYSTEM", items: [
    { id: "settings", icon: Settings, vi: "Cài đặt hệ thống", en: "System settings", soon: true },
  ] },
];
const ALL_ITEMS: NavItem[] = NAV.flatMap((g) => g.items);

const AdminDashboardInner: React.FC = () => {
  const { tr, lang } = useLanguage();
  const [activeTab, setActiveTab] = useState<string>("users");
  const [menuOpen, setMenuOpen] = useState(false);

  const activeItem = ALL_ITEMS.find((item) => item.id === activeTab) || ALL_ITEMS[0];
  const activeLabel = lang === "en" ? activeItem.en : activeItem.vi;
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
          <span><strong>DayCare</strong><small>{tr("QUẢN TRỊ HỆ THỐNG", "SYSTEM ADMIN")}</small></span>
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
                    {n.soon && <em className="fs-soon">{tr("Sắp có", "Soon")}</em>}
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
          <div className="fh-title">{activeLabel}</div>
          <div>
            {activeTab === "users" ? (
              <UserManagementView />
            ) : activeTab === "staff" ? (
              <CenterStaffView />
            ) : activeTab === "dose_history" ? (
              <MedicationDoseHistoryView />
            ) : activeTab === "schedules" ? (
              <PackageScheduleView />
            ) : (
              <div className="w-full min-h-[300px] border-2 border-dashed border-slate-300 rounded-xl bg-white/50 flex items-center justify-center">
                <p className="text-slate-400 text-sm">
                  {tr("Nội dung", "Content of")} <span className="font-semibold">{activeLabel}</span> {tr("sẽ được hiển thị tại đây", "will be shown here")}
                </p>
              </div>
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

export const AdminDashboard: React.FC = () => (
  <LanguageProvider>
    <AdminDashboardInner />
  </LanguageProvider>
);

export default AdminDashboard;
