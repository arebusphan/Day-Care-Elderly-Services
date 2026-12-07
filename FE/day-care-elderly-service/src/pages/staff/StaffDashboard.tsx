import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import NotificationBell from "../../components/NotificationBell";
import AccountMenu from "../../components/AccountMenu";
import AssignedElderlyView from "./AssignedElderlyView";
import CareLogView from "./CareLogView";
import AttendanceView from "./AttendanceView";
import MedicationPlanView from "./MedicationPlanView";
import MedicationDoseHistoryView from "./MedicationDoseHistoryView";
import StaffOverviewView from "./StaffOverviewView";
import MessagesView from "../../components/MessagesView";
import MyScheduleView from "./MyScheduleView";
import IncidentReportsView from "../center/IncidentReportsView";
import MedicalSuppliesView from "../center/MedicalSuppliesView";
import SupplySettlementsView from "./SupplySettlementsView";

export const StaffDashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const menuItems = [
    { id: "overview", label: "Tổng Quan Ca Trực" },
    { id: "assigned_elderly", label: "Danh Sách Người Cao Tuổi" },
    { id: "attendance", label: "Điểm Danh" },
    { id: "carelog", label: "Carelog" },
    { id: "incidents", label: "Báo Cáo Sự Cố" },
    { id: "medical_supplies", label: "Vật Tư Y Tế" },
    { id: "supply_settlements", label: "Thanh Toán Vật Tư" },
    { id: "medication", label: "Kế Hoạch Thuốc" },
    { id: "dose_history", label: "Lịch Sử Cho Uống" },
    { id: "messages", label: "Tin Nhắn" },
    { id: "my_schedule", label: "Lịch & Đơn Nghỉ" },
  ];

  const [activeTab, setActiveTab] = useState<string>("overview");

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  const activeItem = menuItems.find((item) => item.id === activeTab) || menuItems[0];

  return (
    <div className="dashboard-shell flex h-screen w-full bg-slate-100 text-slate-800 overflow-hidden">
      {/* SIDEBAR BÊN TRÁI */}
      <aside className="dashboard-sidebar w-64 flex-shrink-0 flex flex-col justify-between bg-white border-r border-slate-200">
        <div>
          {/* Header Sidebar */}
          <div className="dashboard-sidebar-heading p-5 border-b border-slate-200">
            <Link to="/" className="dashboard-brand-row"><span className="dashboard-brand-mark">☀</span><span><strong>DayCare</strong><small>CHĂM SÓC BAN NGÀY</small></span></Link>
            <h2 className="dashboard-portal-title text-lg font-bold text-slate-900 leading-tight">Không gian nhân viên</h2>
            <p className="text-xs text-slate-500 mt-1">
              {user?.fullName || user?.email || "Điều dưỡng / Nhân viên"}
            </p>
            <span className="dashboard-role-badge inline-block mt-2 px-2 py-0.5 text-[11px] font-semibold bg-teal-50 text-teal-700 border border-teal-200 rounded">
              Vai trò: Điều Dưỡng
            </span>
          </div>

          {/* Danh sách các mục (Không dùng icon) */}
          <nav className="dashboard-nav p-3 space-y-1 overflow-y-auto">
            {menuItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`dashboard-nav-item w-full text-left px-3.5 py-2.5 rounded-lg text-sm font-medium transition ${
                    isActive
                      ? "bg-teal-600 text-white font-semibold shadow-sm"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Nút Về Trang Chủ và Đăng Xuất */}
        <div className="dashboard-sidebar-footer p-4 border-t border-slate-200 space-y-2 bg-slate-50">
          <Link
            to="/"
            className="block w-full text-center py-2 px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition"
          >
            Về Trang Chủ
          </Link>
          <button
            onClick={handleLogout}
            className="block w-full text-center py-2 px-3 text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 transition"
          >
            Đăng Xuất
          </button>
        </div>
      </aside>

      {/* Nội dung dashboard */}
      <main className="dashboard-main flex-1 flex flex-col overflow-y-auto bg-slate-50">
        {/* Topbar hiển thị tên mục hiện tại */}
        <header className="dashboard-topbar h-14 bg-white border-b border-slate-200 flex items-center px-6 justify-between flex-shrink-0">
          <h1 className="text-base font-bold text-slate-800">{activeItem.label}</h1>
          <div className="flex items-center gap-1">
            <NotificationBell />
            <AccountMenu />
          </div>
        </header>

        {/* Vùng nội dung để trống */}
              <div className="dashboard-content flex-1 p-6">
                  {activeTab === "overview" ? (
                      <StaffOverviewView onNavigate={setActiveTab} />
                  ) : activeTab === "assigned_elderly" ? (
                      <AssignedElderlyView />
                  ) : activeTab === "carelog" ? (
                      <CareLogView />
                  ) : activeTab === "incidents" ? (
                      <IncidentReportsView />
                  ) : activeTab === "medical_supplies" ? (
                      <MedicalSuppliesView />
                  ) : activeTab === "supply_settlements" ? (
                      <SupplySettlementsView />
                  ) : activeTab === "my_schedule" ? (
                      <MyScheduleView />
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
      </main>
    </div>
  );
};

export default StaffDashboard;
