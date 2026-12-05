import { useState } from "react";
import { Link } from "react-router-dom";
import { HeartPulse, LayoutDashboard, LogOut, Menu, Shield, Sun, User, Users, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";

const navItems = [
  { label: "Trang chủ", href: "#home" },
  { label: "Về chúng tôi", href: "#about" },
  { label: "Dịch vụ", href: "#services" },
  { label: "Giờ hoạt động", href: "#hours" },
  { label: "Gói dịch vụ", href: "#packages" },
  { label: "Khoảnh khắc", href: "#blog" },
  { label: "Liên hệ", href: "#contact" },
];

export default function Header() {
  const { user, isAuthenticated, openAuthModal, logout, getDashboardUrl } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const role = user?.roles?.[0];
  const roleIcon = role?.toLowerCase() === "admin" ? <Shield size={12} /> : role?.toLowerCase() === "staff" ? <HeartPulse size={12} /> : <Users size={12} />;
  const roleLabel = role?.toLowerCase() === "admin" ? "Admin" : role?.toLowerCase() === "staff" ? "Điều dưỡng" : "Người thân";

  return (
    <header className="site-header">
      <div className="site-header-inner home-container">
        <Link to="/" className="site-brand" aria-label="DayCare - Trang chủ">
          <span className="brand-mark"><Sun size={21} /></span>
          <span className="brand-name">DayCare<small>CHĂM SÓC BAN NGÀY</small></span>
        </Link>

        <nav className="site-nav" aria-label="Điều hướng chính">
          {navItems.map((item) => <a href={item.href} key={item.href}>{item.label}</a>)}
        </nav>

        <div className="header-actions">
          {isAuthenticated && user ? (
            <>
              <div className="header-user">
                <span className="user-avatar"><User size={16} /></span>
                <span className="user-details"><strong>{user.fullName || user.email}</strong>{role && <small>{roleIcon}{roleLabel}</small>}</span>
              </div>
              <Link to={getDashboardUrl()} className="header-login header-dashboard"><LayoutDashboard size={15} /><span>Bảng điều khiển</span></Link>
              <button type="button" onClick={logout} className="header-icon-button" title="Đăng xuất" aria-label="Đăng xuất"><LogOut size={17} /></button>
            </>
          ) : (
            <>
              <button type="button" className="header-register" onClick={() => openAuthModal("register")}>Đăng ký</button>
              <button type="button" className="header-login" onClick={() => openAuthModal("login")}>Đăng nhập</button>
            </>
          )}
          <button type="button" className="mobile-menu-toggle" aria-label={menuOpen ? "Đóng menu" : "Mở menu"} aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
      {menuOpen && (
        <nav className="mobile-nav" aria-label="Điều hướng trên điện thoại">
          {navItems.map((item) => <a href={item.href} key={item.href} onClick={() => setMenuOpen(false)}>{item.label}</a>)}
        </nav>
      )}
    </header>
  );
}
