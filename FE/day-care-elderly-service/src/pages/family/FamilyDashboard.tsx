import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import NotificationBell from "../../components/NotificationBell";
import AccountMenu from "../../components/AccountMenu";
import ElderlyProfileView from "./ElderlyProfileView";
import { ServicePackagesView } from "./ServicePackagesView";
import { BillingView } from "./BillingView";
import FamilyAttendanceView from "./FamilyAttendanceView";
import FamilyHealthTrackingView from "./FamilyHealthTrackingView";
import FamilyHealthHistoryView from "./FamilyHealthHistoryView";
import FamilyOverviewView from "./FamilyOverviewView";
import FamilyMessagesView from "./FamilyMessagesView";
import FamilyFeedbackView from "./FamilyFeedbackView";
import FamilyAdditionalServicesView from "./FamilyAdditionalServicesView";
import FamilyMyServicesView from "./FamilyMyServicesView";

export const FamilyDashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const menuItems = [
    { id: "my_elderly", label: "Hồ sơ người thân" },
    { id: "overview", label: "Tổng quan hoạt động" },
    { id: "attendence", label: "Điểm danh" },
    { id: "health_tracking", label: "Theo dõi sức khỏe" },
    { id: "health_history", label: "Lịch sử sức khỏe" },
    { id: "messages", label: "Tin nhắn" },
    { id: "feedback", label: "Đánh giá dịch vụ" },

    { id: "services", label: "Gói dịch vụ & đăng ký" },
    { id: "my_services", label: "Dịch vụ của tôi" },
    { id: "addons", label: "Dịch vụ bổ sung" },
    { id: "billing", label: "Hóa đơn & chi phí" },

  ];

  // Mặc định chọn mục "Hồ sơ người thân" để bạn test ngay
  const [activeTab, setActiveTab] = useState<string>("my_elderly");

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  const activeItem = menuItems.find((item) => item.id === activeTab) || menuItems[0];

  return (
    <div className="dashboard-shell flex h-screen w-full bg-slate-100 text-slate-800 overflow-hidden font-sans">
      {/* SIDEBAR BÊN TRÁI (TEXT-ONLY, KHÔNG DÙNG ICON) */}
      <aside className="dashboard-sidebar w-64 flex-shrink-0 flex flex-col justify-between bg-white border-r border-slate-200">
        <div>
          {/* Header Sidebar */}
          <div className="dashboard-sidebar-heading p-5 border-b border-slate-200">
            <Link to="/" className="dashboard-brand-row"><span className="dashboard-brand-mark">☀</span><span><strong>DayCare</strong><small>CHĂM SÓC BAN NGÀY</small></span></Link>
            <h2 className="dashboard-portal-title text-lg font-bold text-slate-900 leading-tight">Không gian gia đình</h2>
            <p className="text-xs text-slate-500 mt-1">
              {user?.fullName || user?.email || "Người thân"}
            </p>
            <span className="dashboard-role-badge inline-block mt-2 px-2 py-0.5 text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200 rounded">
              Vai trò: Người thân
            </span>
          </div>

          {/* Danh sách các mục */}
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

      {/* BÊN PHẢI: HIỂN THỊ NỘI DUNG MỤC ĐƯỢC CHỌN */}
      <main className="dashboard-main flex-1 flex flex-col overflow-y-auto bg-slate-50">
        {/* Topbar */}
        <header className="dashboard-topbar h-14 bg-white border-b border-slate-200 flex items-center px-6 justify-between flex-shrink-0">
          <h1 className="text-base font-bold text-slate-800">{activeItem.label}</h1>
          <div className="flex items-center gap-1">
            <NotificationBell />
            <AccountMenu />
          </div>
        </header>

        {/* Khu vực nội dung */}
        <div className="dashboard-content flex-1 p-6">
          <div className={activeTab === "services" ? "" : "hidden"}>
            <ServicePackagesView
              onBackToProfile={() => setActiveTab("my_elderly")}
              onNavigateToBilling={() => setActiveTab("billing")}
              onNavigateToAddServices={() => setActiveTab("addons")}
            />
          </div>
          {activeTab === "services" ? null : activeTab === "my_elderly" ? (
            <ElderlyProfileView onNavigateToServices={() => setActiveTab("services")} />
          ) : activeTab === "addons" ? (
            <FamilyAdditionalServicesView
              onNavigateToMessages={() => setActiveTab("messages")}
              onNavigateToMyServices={() => setActiveTab("my_services")}
              onNavigateToProfile={() => setActiveTab("my_elderly")}
              onReturnToRegistration={() => setActiveTab("services")}
            />
          ) : activeTab === "my_services" ? (
            <FamilyMyServicesView
              onNavigateToPackages={() => setActiveTab("services")}
              onNavigateToAddServices={() => setActiveTab("addons")}
              onNavigateToBilling={() => setActiveTab("billing")}
            />
          ) : activeTab === "billing" ? (
            <BillingView onNavigateToServices={() => setActiveTab("services")} />
          ) : activeTab === "attendence" ? (
            <FamilyAttendanceView />
          ) : activeTab === "health_tracking" ? (
            <FamilyHealthTrackingView />
          ) : activeTab === "health_history" ? (
            <FamilyHealthHistoryView />
          ) : activeTab === "messages" ? (
            <FamilyMessagesView />
          ) : activeTab === "feedback" ? (
            <FamilyFeedbackView />
          ) : activeTab === "overview" ? (
            <FamilyOverviewView onNavigate={setActiveTab} />
          ) : (
            <div className="w-full h-full min-h-[350px] border-2 border-dashed border-slate-300 rounded-xl bg-white/50 flex flex-col items-center justify-center text-center p-6">
              <p className="text-sm font-semibold text-slate-600">Khu vực {activeItem.label}</p>
              <p className="text-xs text-slate-400 mt-1">Đang để trống sẵn sàng để thiết kế nội dung sau.</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default FamilyDashboard;
