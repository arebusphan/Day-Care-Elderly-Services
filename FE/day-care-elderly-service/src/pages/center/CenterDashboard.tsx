import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import NotificationBell from "../../components/NotificationBell";
import AccountMenu from "../../components/AccountMenu";
import { CalendarCheck, CalendarDays, Users2, UserCheck, LogOut, Home, History, AlertTriangle, Package, ClipboardCheck, LayoutDashboard, BarChart3, MessageSquare, FileText, ListChecks, Star, Bus, RefreshCw, Banknote } from "lucide-react";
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
import CenterRefundsView from "./CenterRefundsView";
import CenterFinanceReportView from "./CenterFinanceReportView";

export const CenterDashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const menuItems = [
    {
      id: "overview",
      label: "Tổng Quan",
      subLabel: "Tình hình trong ngày",
      icon: LayoutDashboard,
    },
    {
      id: "daily-planning",
      label: "Lập Kế Hoạch Ngày Mai",
      subLabel: "5 Bước Tự Động Phân Công",
      icon: CalendarCheck,
    },
    {
      id: "shift-assignment",
      label: "Lịch Phân Ca & Nhóm Chăm Sóc",
      subLabel: "Xem và điều chỉnh nhóm",
      icon: CalendarDays,
    },
    {
      id: "plan-history",
      label: "Lịch Sử Kế Hoạch & Phân Công",
      subLabel: "Kiểm tra nhật ký các ngày",
      icon: History,
    },
    {
      id: "staff-list",
      label: "Quản Lý Nhân Viên",
      subLabel: "Danh sách, tạo mới & lịch làm việc",
      icon: UserCheck,
    },
    {
      id: "elderly-list",
      label: "Danh Sách Người Cao Tuổi",
      subLabel: "Hồ sơ sức khỏe & phân loại",
      icon: Users2,
    },
    {
      id: "attendance",
      label: "Điểm Danh",
      subLabel: "Theo dõi đến / về theo ngày",
      icon: ClipboardCheck,
    },
    {
      id: "package-schedules",
      label: "Lịch Hoạt Động Theo Gói",
      subLabel: "Lịch mẫu cho từng đối tượng bệnh",
      icon: ListChecks,
    },
    {
      id: "incidents",
      label: "Báo Cáo Sự Cố",
      subLabel: "Xử lý & xác nhận vật tư",
      icon: AlertTriangle,
    },
    {
      id: "supplies",
      label: "Vật Tư Y Tế",
      subLabel: "Tồn kho & cảnh báo sắp hết",
      icon: Package,
    },
    {
      id: "staff-requests",
      label: "Duyệt Đơn Nghỉ / Đổi Ca",
      subLabel: "Đơn của nhân viên",
      icon: FileText,
    },
    {
      id: "messages",
      label: "Tin Nhắn",
      subLabel: "Trao đổi với gia đình",
      icon: MessageSquare,
    },
    {
      id: "shuttle",
      label: "Đưa Đón",
      subLabel: "Duyệt đăng ký & danh sách hôm nay",
      icon: Bus,
    },
    {
      id: "refunds",
      label: "Hoàn tiền",
      subLabel: "Yêu cầu chờ chuyển khoản",
      icon: RefreshCw,
    },
    {
      id: "feedback",
      label: "Đánh Giá Từ Gia Đình",
      subLabel: "Mức độ hài lòng & nhân viên",
      icon: Star,
    },
    {
      id: "reports",
      label: "Báo Cáo",
      subLabel: "Thống kê theo khoảng ngày",
      icon: BarChart3,
    },
    {
      id: "finance-report",
      label: "Báo Cáo Tài Chính",
      subLabel: "Doanh thu và vật tư đã dùng",
      icon: Banknote,
    },
  ];

  const [activeTab, setActiveTab] = useState<string>("overview");
  const [calendarTargetDate, setCalendarTargetDate] = useState<string | undefined>(undefined);

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  const handleViewDateInCalendar = (date: string) => {
    setCalendarTargetDate(date);
    setActiveTab("shift-assignment");
  };

  const activeItem = menuItems.find((item) => item.id === activeTab) || menuItems[0];

  return (
    <div className="dashboard-shell flex h-screen w-full bg-slate-100 text-slate-800 overflow-hidden">
      {/* SIDEBAR BÊN TRÁI */}
      <aside className="dashboard-sidebar min-h-0 w-64 flex-shrink-0 flex flex-col justify-between bg-white border-r border-slate-200">
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Header Sidebar */}
          <div className="dashboard-sidebar-heading p-5 border-b border-slate-200">
            <Link to="/" className="dashboard-brand-row"><span className="dashboard-brand-mark">☀</span><span><strong>DayCare</strong><small>CHĂM SÓC BAN NGÀY</small></span></Link>
            <h2 className="dashboard-portal-title text-lg font-bold text-slate-900 leading-tight">Quản lý trung tâm</h2>
            <p className="text-xs text-slate-500 mt-1 truncate">
              {user?.fullName || user?.email || "Quản lý trung tâm"}
            </p>
            <span className="dashboard-role-badge inline-block mt-2 px-2 py-0.5 text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded">
              Vai trò: Quản lý Trung Tâm
            </span>
          </div>

          {/* Danh sách các mục */}
          <nav className="dashboard-nav center-dashboard-nav min-h-0 flex-1 p-3 space-y-1.5 overflow-y-scroll overscroll-contain">
            {menuItems.map((item) => {
              const isActive = activeTab === item.id;
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`dashboard-nav-item w-full text-left px-3 py-2.5 rounded-xl transition flex items-start gap-3 ${
                    isActive
                      ? "bg-emerald-600 text-white font-semibold shadow-sm"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon size={18} className={`mt-0.5 shrink-0 ${isActive ? "text-white" : "text-slate-500"}`} />
                  <div>
                    <p className={`text-xs font-bold leading-snug ${isActive ? "text-white" : "text-slate-800"}`}>
                      {item.label}
                    </p>
                    <p className={`text-[10px] leading-tight mt-0.5 ${isActive ? "text-emerald-100" : "text-slate-400"}`}>
                      {item.subLabel}
                    </p>
                  </div>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Nút Về Trang Chủ và Đăng Xuất */}
        <div className="dashboard-sidebar-footer flex-shrink-0 p-4 border-t border-slate-200 space-y-2 bg-slate-50">
          <Link
            to="/"
            className="flex items-center justify-center gap-1.5 w-full py-2 px-3 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition shadow-xs"
          >
            <Home size={14} />
            <span>Về Trang Chủ</span>
          </Link>
          <button
            onClick={handleLogout}
            className="flex items-center justify-center gap-1.5 w-full py-2 px-3 text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 transition shadow-xs"
          >
            <LogOut size={14} />
            <span>Đăng Xuất</span>
          </button>
        </div>
      </aside>

      {/* BÊN PHẢI: NỘI DUNG */}
      <main className="dashboard-main flex-1 flex flex-col overflow-y-auto bg-slate-50">
        {/* Topbar hiển thị tên mục hiện tại */}
        <header className="dashboard-topbar h-14 bg-white border-b border-slate-200 flex items-center px-6 justify-between flex-shrink-0">
          <div className="flex items-center gap-2">
            <activeItem.icon size={18} className="text-emerald-600" />
            <h1 className="text-base font-bold text-slate-800">{activeItem.label}</h1>
            <span className="text-xs text-slate-400 font-normal ml-2 hidden sm:inline">
              • {activeItem.subLabel}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <NotificationBell />
            <AccountMenu />
          </div>
        </header>

        {/* Vùng nội dung */}
        <div className="dashboard-content flex-1 p-6">
          {activeTab === "overview" ? (
            <CenterOverviewView onNavigate={setActiveTab} />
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
            <ShiftCalendarView
              initialDate={calendarTargetDate}
              onGoToPlanning={() => setActiveTab("daily-planning")}
            />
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
      </main>
    </div>
  );
};

export default CenterDashboard;
