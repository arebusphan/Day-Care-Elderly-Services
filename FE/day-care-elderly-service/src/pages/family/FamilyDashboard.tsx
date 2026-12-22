import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  CalendarCheck, ChevronDown, HeartPulse, House, LayoutDashboard, Maximize, MessageCircle,
  Package, Receipt, Star, Sun, UserRound,
  Menu,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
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
import FamilyHomeView from "./FamilyHomeView";
import FamilyAnnouncementModal from "./FamilyAnnouncementModal";
import { useAuth } from "../../context/AuthContext";
import { LanguageProvider, useLanguage } from "../../i18n/LanguageContext";
import LanguageSwitcher from "../../i18n/LanguageSwitcher";
import type { TKey } from "../../i18n/dictionary";
import "./family-shell.css";

type NavLeaf = { id: string; icon?: LucideIcon };
type NavNode = NavLeaf | { id: string; icon: LucideIcon; children: NavLeaf[] };
type NavGroup = { title: TKey; nodes: NavNode[] };
const navKey = (id: string) => ("nav." + id) as TKey;

/** Nhóm menu giống FAP; các id giữ nguyên để không đổi logic chuyển tab bên dưới */
const NAV: NavGroup[] = [
  { title: "nav.g.overview", nodes: [{ id: "home", icon: House }] },
  { title: "nav.g.relative", nodes: [
    { id: "my_elderly", icon: UserRound },
    { id: "overview", icon: LayoutDashboard },
  ] },
  { title: "nav.g.tracking", nodes: [
    { id: "attendence", icon: CalendarCheck },
    { id: "health", icon: HeartPulse, children: [
      { id: "health_tracking" },
      { id: "health_history" },
    ] },
    { id: "messages", icon: MessageCircle },
    { id: "feedback", icon: Star },
  ] },
  { title: "nav.g.services", nodes: [
    { id: "svc", icon: Package, children: [
      { id: "services" },
      { id: "my_services" },
      { id: "addons" },
    ] },
  ] },
  { title: "nav.g.finance", nodes: [{ id: "billing", icon: Receipt }] },
];
const hasChildren = (n: NavNode): n is Extract<NavNode, { children: NavLeaf[] }> => "children" in n;
const ALL_LEAVES: NavLeaf[] = NAV.flatMap((g) => g.nodes.flatMap((n) => (hasChildren(n) ? n.children : [n])));

const FamilyDashboardInner: React.FC = () => {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState<string>("home");
  const [menuOpen, setMenuOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({ health: true });

  const activeItem = ALL_LEAVES.find((item) => item.id === activeTab) || ALL_LEAVES[0];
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
          <span><strong>DayCare</strong><small>{t("brand.tagline")}</small></span>
        </Link>
        <nav className="fh-nav">
          {NAV.map((g) => (
            <div key={g.title}>
              <div className="fh-grp">{t(g.title)}</div>
              {g.nodes.map((n) => {
                const Icon = n.icon;
                if (!hasChildren(n)) {
                  return (
                    <button key={n.id} className={`fh-it${activeTab === n.id ? " on" : ""}`} onClick={() => { setActiveTab(n.id); setMenuOpen(false); }}>
                      <span className="fh-t">{Icon && <Icon size={16} />}</span><b>{t(navKey(n.id))}</b>
                    </button>
                  );
                }
                const open = openGroups[n.id] || n.children.some((c) => c.id === activeTab);
                return (
                  <div key={n.id} className={`fh-ex${open ? " open" : ""}`}>
                    <button className="fh-it" onClick={() => setOpenGroups((s) => ({ ...s, [n.id]: !open }))}>
                      <span className="fh-t">{Icon && <Icon size={16} />}</span><b>{t(navKey(n.id))}</b><u><ChevronDown size={16} /></u>
                    </button>
                    <div className="fh-subs">
                      {n.children.map((c) => (
                        <button key={c.id} className={`fh-sub${activeTab === c.id ? " on" : ""}`} onClick={() => { setActiveTab(c.id); setMenuOpen(false); }}>{t(navKey(c.id))}</button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="fh-aside-foot">
          <Link to="/" className="fh-it"><span className="fh-t"><House size={16} /></span><b>{t("common.backHome")}</b></Link>
        </div>
      </aside>

      <main className="fh-main">
        <header className="fh-header">
          <button className="fh-ib fh-burger" aria-label="Menu" onClick={() => setMenuOpen(true)}><Menu size={20} /></button>
          <div className="fh-sp" />
          <LanguageSwitcher />
          <NotificationBell />
          <button className="fh-ib" title={t("common.fullscreen")} onClick={toggleFullscreen}><Maximize size={20} /></button>
          <AccountMenu />
        </header>

        <div className="fh-wrap">
          <div className="fh-title">{activeTab === "home" ? `${t("home.welcome")}${user?.fullName ? ", " + user.fullName : ""}` : t(navKey(activeItem.id))}</div>
          <FamilyAnnouncementModal onOpenOverview={() => setActiveTab("overview")} />
          <div>
          <div className={activeTab === "services" ? "" : "hidden"}>
            <ServicePackagesView
              onBackToProfile={() => setActiveTab("my_elderly")}
              onNavigateToBilling={() => setActiveTab("billing")}
              onNavigateToAddServices={() => setActiveTab("addons")}
            />
          </div>
          {activeTab === "services" ? null : activeTab === "home" ? (
            <FamilyHomeView onNavigate={setActiveTab} />
          ) : activeTab === "my_elderly" ? (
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
              <p className="text-sm font-semibold text-slate-600">{t(navKey(activeItem.id))}</p>
              <p className="text-xs text-slate-400 mt-1">Đang để trống sẵn sàng để thiết kế nội dung sau.</p>
            </div>
          )}
          </div>
        </div>
        {activeTab !== "messages" && (
          <button className="fh-fab" aria-label={t(navKey("messages"))} onClick={() => { setActiveTab("messages"); setMenuOpen(false); }}><MessageCircle size={24} /></button>
        )}
        <footer className="fh-foot"><span>{t("footer.copyright")}</span><span>{t("footer.version", { v: "1.0.0" })}</span></footer>
      </main>
    </div>
  );
};

export const FamilyDashboard: React.FC = () => (
  <LanguageProvider>
    <FamilyDashboardInner />
  </LanguageProvider>
);

export default FamilyDashboard;
