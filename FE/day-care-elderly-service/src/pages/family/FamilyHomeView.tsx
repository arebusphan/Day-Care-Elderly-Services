import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight, CalendarCheck, CalendarDays, CircleCheck, CirclePlus, FileText, Folder, HandHeart,
  HeartPulse, History, LayoutGrid, MessageCircle, Newspaper, NotebookPen, Package, PackageCheck, Pill,
  Pin, Receipt, ShieldCheck, Star, TriangleAlert, UserRound,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import overviewService from "../../services/overviewService";
import type { FamilyOverview } from "../../services/overviewService";
import notificationService from "../../services/notificationService";
import type { NotificationItem } from "../../services/notificationService";
import { onNotification } from "../../services/chatHub";
import { useLiveRefresh } from "../../services/useLiveRefresh";
import { useLanguage } from "../../i18n/LanguageContext";
import type { TKey } from "../../i18n/dictionary";

/** Nhãn + icon + màu cho từng loại thông báo (loại lạ → "Thông báo") */
type Meta = { label: TKey; icon: LucideIcon; tone: "" | "r" | "w" };
const TYPE_META: Record<string, Meta> = {
  CareLog: { label: "ntype.care", icon: NotebookPen, tone: "" },
  MedicationDue: { label: "ntype.med", icon: Pill, tone: "" },
  MedicationOverdue: { label: "ntype.med", icon: Pill, tone: "w" },
};
const metaOf = (type: string): Meta => {
  if (TYPE_META[type]) return TYPE_META[type];
  const t = type.toLowerCase();
  if (t.includes("incident")) return { label: "ntype.incident", icon: TriangleAlert, tone: "w" as const };
  if (t.includes("bill") || t.includes("payment") || t.includes("invoice")) return { label: "ntype.bill", icon: Receipt, tone: "w" as const };
  if (t.includes("attend") || t.includes("check")) return { label: "ntype.attend", icon: CalendarCheck, tone: "" as const };
  if (t.includes("health") || t.includes("vital")) return { label: "ntype.health", icon: HeartPulse, tone: "" as const };
  if (t.includes("message") || t.includes("chat")) return { label: "ntype.message", icon: MessageCircle, tone: "" as const };
  return { label: "ntype.other", icon: FileText, tone: "" as const };
};


interface Props {
  onNavigate: (tab: string) => void;
}

/** Trang chủ gia đình: hồ sơ người thân + chỉ số hôm nay + cập nhật mới nhất + menu nhanh */
export function FamilyHomeView({ onNavigate }: Props) {
  const { t, locale } = useLanguage();
  const time = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }) : "—");
  const dateLong = (d: string) => new Date(d.slice(0, 10) + "T00:00:00").toLocaleDateString(locale, { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
  const dateTime = (iso: string) => new Date(iso).toLocaleString(locale, { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const [data, setData] = useState<FamilyOverview | null>(null);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [memberId, setMemberId] = useState<number | null>(null);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [ov, nt] = await Promise.all([overviewService.familyOverview(), notificationService.getMine(false, 30)]);
      if (ov.data) setData(ov.data);
      if (nt.success && nt.data) setItems(nt.data.items);
    } catch {
      /* im lặng: lỗi mạng tạm thời */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const id = window.setInterval(load, 60_000);
    const off = onNotification(load);
    return () => { window.clearInterval(id); off(); };
  }, [load]);
  useLiveRefresh(["attendance", "incidents", "health"], load);

  const members = data?.members ?? [];
  const m = members.find((x) => x.elderlyId === memberId) ?? members[0];

  const types = useMemo(() => Array.from(new Set(items.map((i) => metaOf(i.notificationType).label))), [items]);
  const shown = items.filter((i) => filter === "all" || metaOf(i.notificationType).label === filter);

  if (loading && !data) return <p className="fh-empty">{t("common.loading")}</p>;

  const pkg = m?.packages?.[0];
  const doseText = m ? `${m.doses.given}/${m.doses.total}` : "—";
  const quick: { group: TKey; rows: { tab: string; icon: LucideIcon; label: TKey }[] }[] = [
    { group: "nav.g.tracking", rows: [
      { tab: "attendence", icon: CalendarCheck, label: "nav.attendence" },
      { tab: "health_tracking", icon: HeartPulse, label: "nav.health_tracking" },
      { tab: "health_history", icon: History, label: "nav.health_history" },
      { tab: "messages", icon: MessageCircle, label: "nav.messages" },
    ] },
    { group: "nav.g.services", rows: [
      { tab: "services", icon: Package, label: "nav.services" },
      { tab: "my_services", icon: PackageCheck, label: "nav.my_services" },
      { tab: "addons", icon: CirclePlus, label: "nav.addons" },
    ] },
    { group: "nav.g.finance", rows: [{ tab: "billing", icon: Receipt, label: "nav.billing" }] },
    { group: "nav.g.relative", rows: [
      { tab: "my_elderly", icon: UserRound, label: "nav.my_elderly" },
      { tab: "feedback", icon: Star, label: "nav.feedback" },
    ] },
  ];

  return (
    <>
      <section className="fh-hero">
        <div className="fh-profile">
          <div className="fh-pic"><HandHeart size={38} /></div>
          <div>
            <small>{t("home.profileLabel")}</small>
            <b>{m ? m.fullName : t("home.noProfile")}</b>
            {m ? <span style={{ opacity: 0.85 }}>{data ? dateLong(data.date) : ""}</span> : <span style={{ opacity: 0.85 }}>{t("home.createProfile")}</span>}
            {members.length > 1 && (
              <select value={m?.elderlyId} onChange={(e) => setMemberId(Number(e.target.value))}>
                {members.map((x) => <option key={x.elderlyId} value={x.elderlyId}>{x.fullName}</option>)}
              </select>
            )}
          </div>
        </div>
        <div className="fh-stats">
          <div className="fh-stat">
            <div className="fh-lb"><span><ShieldCheck size={16} /></span>{t("home.status")}</div>
            <b className={m?.status === "Absent" ? "fh-bd" : "fh-ok"}>{m ? t(`status.${m.status}` as TKey) : "—"}</b>
          </div>
          <div className="fh-stat">
            <div className="fh-lb"><span><CircleCheck size={16} /></span>{t("home.today")}</div>
            <b>{t("home.arrive", { t: m ? time(m.checkInAt) : "—" })}</b>
            <em>{t("home.leave", { t: m ? time(m.checkOutAt) : "—" })}</em>
          </div>
          <div className="fh-stat">
            <div className="fh-lb"><span><PackageCheck size={16} /></span>{t("home.package")}</div>
            <b>{pkg?.packageName ?? t("home.noPackage")}</b>
            {m && m.packages.length > 1 && <em>{t("home.morePackages", { n: m.packages.length - 1 })}</em>}
          </div>
          <div className="fh-stat">
            <div className="fh-lb"><span><CalendarDays size={16} /></span>{t("home.expires")}</div>
            <b>{pkg?.endDate ? dateLong(pkg.endDate) : "—"}</b>
          </div>
          <div className="fh-stat hl">
            <div className="fh-lb"><span><Pill size={16} /></span>{t("home.meds")}</div>
            <b className={m && m.doses.pending > 0 ? "fh-wn" : "fh-ok"}>{doseText}</b>
            <em>{m ? t("home.openIncidents", { n: m.openIncidents.length }) : ""}</em>
          </div>
        </div>
      </section>

      <section className="fh-cols">
        <div className="fh-card">
          <div className="fh-ch">
            <Newspaper size={22} /><b>{t("home.latest")}</b>
            <button className="fh-more" onClick={() => onNavigate("overview")}>{t("home.viewOverview")} <ArrowRight size={15} /></button>
          </div>
          <div className="fh-chips">
            {t("home.type")}
            <button className={`fh-chip${filter === "all" ? " on" : ""}`} onClick={() => setFilter("all")}>{t("home.all")}</button>
            {types.map((k) => (
              <button key={k} className={`fh-chip${filter === k ? " on" : ""}`} onClick={() => setFilter(k)}>{t(k)}</button>
            ))}
          </div>
          {shown.length === 0 ? (
            <p className="fh-empty">{t("home.empty")}</p>
          ) : (
            shown.slice(0, 10).map((n) => {
              const meta = metaOf(n.notificationType);
              const Icon = meta.icon;
              return (
                <button key={n.notificationId} className="fh-item" onClick={() => notificationService.markRead(n.notificationId).then(load)}>
                  <div className={`fh-ico ${meta.tone}`}><Icon size={20} /></div>
                  <div>
                    <p>{n.title}{n.message ? ` – ${n.message}` : ""}</p>
                    <div className="fh-meta">
                      {!n.isRead && <span className="fh-pin"><Pin size={13} />{t("home.new")}</span>}
                      <span><Folder size={13} />{t(meta.label)}</span>
                      <span><CalendarDays size={13} />{dateTime(n.createdAt)}</span>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="fh-card fh-qm">
          <div className="fh-ch">
            <i><LayoutGrid size={22} /></i>
            <div><b>{t("home.quick")}</b><small>{t("home.quickSub")}</small></div>
          </div>
          <div className="fh-qlist">
            {quick.map((g) => (
              <div key={g.group}>
                <div className="fh-qg">{t(g.group)}</div>
                {g.rows.map((r) => (
                  <button key={r.tab} className={`fh-qa${r.tab === "messages" ? " fh-qa-msg" : ""}`} onClick={() => onNavigate(r.tab)}>
                    <span><r.icon size={18} /></span>{t(r.label)}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

export default FamilyHomeView;
