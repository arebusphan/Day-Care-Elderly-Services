import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import NotificationBell from "../../components/NotificationBell";
import AccountMenu from "../../components/AccountMenu";
import UserManagementView from "./UserManagementView";
import CenterStaffView from "../center/CenterStaffView";
import PackageScheduleView from "../center/PackageScheduleView";
import MedicationDoseHistoryView from "../staff/MedicationDoseHistoryView";

export const AdminDashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  // Đã có API: Người dùng, Nhân viên, lịch sử cho uống. Các tab còn lại giữ chỗ.
  const menuItems = [
    { id: "overview", label: "Tổng quan hệ thống" },
    { id: "users", label: "Quản lý người dùng" },
    { id: "staff", label: "Quản lý nhân viên" },
    { id: "dose_history", label: "Lịch sử cho uống" },
    { id: "elderly", label: "Hồ sơ người cao tuổi" },
    { id: "services", label: "Gói dịch vụ" },
    { id: "rooms", label: "Phòng & khu chức năng" },
    { id: "schedules", label: "Lịch trực & hoạt động" },
    { id: "billing", label: "Quản lý hóa đơn" },
    { id: "reports", label: "Báo cáo & thống kê" },
    { id: "settings", label: "Cài đặt hệ thống" },
  ];

  const [activeTab, setActiveTab] = useState<string>("users");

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
            <h2 className="dashboard-portal-title text-lg font-bold text-slate-900 leading-tight">Quản trị hệ thống</h2>
            <p className="text-xs text-slate-500 mt-1">
              {user?.fullName || user?.email || "Quản trị viên"}
            </p>
            <span className="dashboard-role-badge inline-block mt-2 px-2 py-0.5 text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 rounded">
              Vai trò: Quản trị viên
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
                      ? "bg-blue-600 text-white font-semibold shadow-sm"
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
            Về trang chủ
          </Link>
          <button
            onClick={handleLogout}
            className="block w-full text-center py-2 px-3 text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 transition"
          >
            Đăng xuất
          </button>
        </div>
      </aside>

      {/* BÊN PHẢI: NỘI DUNG TAB */}
      <main className="dashboard-main flex-1 flex flex-col overflow-y-auto bg-slate-50">
        {/* Topbar hiển thị tên mục hiện tại */}
        <header className="dashboard-topbar h-14 bg-white border-b border-slate-200 flex items-center px-6 justify-between flex-shrink-0">
          <h1 className="text-base font-bold text-slate-800">{activeItem.label}</h1>
          <div className="flex items-center gap-1">
            <NotificationBell />
            <AccountMenu />
          </div>
        </header>

        {/* Vùng nội dung */}
        <div className="dashboard-content flex-1 p-6">
          {activeTab === "users" ? (
            <UserManagementView />
          ) : activeTab === "staff" ? (
            <CenterStaffView />
          ) : activeTab === "dose_history" ? (
            <MedicationDoseHistoryView />
          ) : activeTab === "schedules" ? (
            <PackageScheduleView />
          ) : (
            <div className="w-full h-full min-h-[300px] border-2 border-dashed border-slate-300 rounded-xl bg-white/50 flex items-center justify-center">
              <p className="text-slate-400 text-sm">
                Nội dung <span className="font-semibold">{activeItem.label}</span> sẽ được hiển thị tại đây
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default AdminDashboard;
