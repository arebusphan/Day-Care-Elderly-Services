import { useLiveRefresh } from "../../services/useLiveRefresh";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  ArrowRight, CalendarCheck, CheckCircle2, Clock, LayoutGrid, Loader2, MessageCircle, NotebookPen, Pill, RefreshCw,
  Siren, Stethoscope, TriangleAlert, Users,
} from "lucide-react";
import overviewService from "../../services/overviewService";
import type { MemberStatus, StaffOverview } from "../../services/overviewService";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../i18n/LanguageContext";

const STATUS_VI: Record<MemberStatus, string> = { Present: "Đang có mặt", Left: "Đã về", NotArrived: "Chưa đến", Absent: "Báo vắng" };
const STATUS_EN: Record<MemberStatus, string> = { Present: "Present", Left: "Gone home", NotArrived: "Not arrived", Absent: "Absent" };
const STATUS_TONE: Record<MemberStatus, string> = { Present: "ok", Left: "in", NotArrived: "mu", Absent: "bad" };

/** Tổng quan ca trực: nhóm phụ trách, tiến độ care log, thuốc sắp tới (BR-33: chỉ cụ được phân) */
export function StaffOverviewView({ onNavigate }: { onNavigate?: (tab: string) => void }) {
  const { tr, lang, locale } = useLanguage();
  const { user } = useAuth();
  const [data, setData] = useState<StaffOverview | null>(null);
  const [loading, setLoading] = useState(false);

  const time = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }) : "—");
  const dateLong = (d: string) =>
    new Date(d.slice(0, 10) + "T00:00:00").toLocaleDateString(locale, { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });

  const load = async () => {
    setLoading(true);
    try {
      const res = await overviewService.staffOverview();
      if (res.data) setData(res.data);
    } catch {
      toast.error(tr("Không tải được tổng quan ca trực.", "Could not load the shift overview."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useLiveRefresh(["attendance", "incidents", "health"], load);

  if (!data) return <p className="py-10 text-center text-sm text-muted-foreground">{loading ? tr("Đang tải...", "Loading...") : tr("Chưa có dữ liệu.", "No data yet.")}</p>;

  const present = data.members.filter((m) => m.status === "Present").length;
  const closed = data.members.filter((m) => m.closed).length;
  const hasAlert = data.openIncidents > 0 || data.doses.overdue > 0;
  const hour = new Date().getHours();
  const greeting = hour < 11 ? tr("Chào buổi sáng", "Good morning") : hour < 17 ? tr("Chào buổi chiều", "Good afternoon") : tr("Chào buổi tối", "Good evening");
  const statusLabel = (s: MemberStatus) => (lang === "en" ? STATUS_EN[s] : STATUS_VI[s]);

  const groupText = data.group
    ? `${tr("Nhóm", "Group")} ${data.group.groupName} (${data.group.groupType === "Support" ? tr("cần hỗ trợ", "needs support") : tr("bình thường", "normal")})`
    : data.hasPublishedPlan
      ? tr("Bạn chưa được phân nhóm hôm nay", "You are not assigned to a group today")
      : tr("Hôm nay chưa có kế hoạch được công bố", "No plan has been published today");

  const quick: { tab: string; icon: typeof Users; label: string; badge?: number }[] = [
    { tab: "attendance", icon: CalendarCheck, label: tr("Điểm danh cụ đến / về", "Check elderly in / out") },
    { tab: "carelog", icon: NotebookPen, label: tr("Ghi nhật ký chăm sóc", "Write care log") },
    { tab: "medication", icon: Pill, label: tr("Cho uống thuốc", "Give medication"), badge: data.doses.pending },
    { tab: "incidents", icon: Siren, label: tr("Báo cáo sự cố mới", "Report a new incident") },
    { tab: "messages", icon: MessageCircle, label: tr("Tin nhắn gia đình", "Family messages") },
  ];

  return (
    <>
      <div className="fs-greet" style={{ display: "none" }}>{greeting}</div>
      {hasAlert && (
        <div className="fs-alert" role="alert">
          <TriangleAlert size={20} />
          <span>
            {data.openIncidents > 0 && <b>{tr(`Có ${data.openIncidents} sự cố đang mở`, `${data.openIncidents} open incident(s)`)}</b>}
            {data.openIncidents > 0 && data.doses.overdue > 0 && " "}
            {data.doses.overdue > 0 && (data.openIncidents > 0
              ? tr(`và ${data.doses.overdue} liều thuốc quá giờ cần xử lý trước.`, `and ${data.doses.overdue} overdue dose(s) need attention first.`)
              : <b>{tr(`${data.doses.overdue} liều thuốc quá giờ cần xử lý.`, `${data.doses.overdue} overdue dose(s) need attention.`)}</b>)}
          </span>
          {onNavigate && <button onClick={() => onNavigate(data.openIncidents > 0 ? "incidents" : "medication")}>
            {data.openIncidents > 0 ? tr("Xem sự cố →", "View incidents →") : tr("Xem thuốc →", "View medication →")}
          </button>}
        </div>
      )}

      <section className="fh-hero">
        <div className="fh-profile">
          <div className="fh-pic"><Stethoscope size={38} /></div>
          <div>
            <small>{tr("CA TRỰC HÔM NAY", "TODAY'S SHIFT")}</small>
            <b>{dateLong(data.date)}</b>
            <span style={{ opacity: 0.9, display: "flex", alignItems: "center", gap: 6 }}><Clock size={15} />{greeting}{user?.fullName ? `, ${user.fullName}` : ""}</span>
            <span style={{ opacity: 0.9, display: "flex", alignItems: "center", gap: 6, marginTop: 2 }}><Users size={15} />{groupText}</span>
          </div>
        </div>
        <div className="fh-stats s4">
          <div className="fh-stat hl">
            <div className="fh-lb"><span><Users size={16} /></span>{tr("Cụ phụ trách", "Assigned elderly")}</div>
            <b className="big">{data.members.length}</b>
            <em>{tr(`${present} đang có mặt`, `${present} present`)}</em>
          </div>
          <div className="fh-stat">
            <div className="fh-lb"><span><CheckCircle2 size={16} /></span>{tr("Nhật ký đã chốt", "Care logs closed")}</div>
            <b className={`big${closed === data.members.length && closed > 0 ? " fh-ok" : ""}`}>{closed}/{data.members.length}</b>
            <em>{tr(`còn ${data.members.length - closed} cụ chưa chốt`, `${data.members.length - closed} not closed yet`)}</em>
          </div>
          <div className={`fh-stat${data.doses.overdue > 0 ? " warn" : ""}`}>
            <div className="fh-lb"><span><Pill size={16} /></span>{tr("Thuốc chờ cho uống", "Doses waiting")}</div>
            <b className="big">{data.doses.pending}</b>
            <em>{data.doses.overdue > 0 ? tr(`${data.doses.overdue} liều quá giờ`, `${data.doses.overdue} overdue`) : tr("Không có liều quá giờ", "No overdue doses")}</em>
          </div>
          <div className={`fh-stat${data.openIncidents > 0 ? " bad" : ""}`}>
            <div className="fh-lb"><span><Siren size={16} /></span>{tr("Sự cố đang mở", "Open incidents")}</div>
            <b className="big">{data.openIncidents}</b>
            <em>{tr(`${data.unreadNotifications} thông báo chưa đọc`, `${data.unreadNotifications} unread notification(s)`)}</em>
          </div>
        </div>
      </section>

      <section className="fh-cols">
        <div className="fh-card">
          <div className="fh-ch">
            <Users size={22} /><b>{tr("Cụ trong nhóm", "Elderly in your group")}</b>
            <button className="fh-more" onClick={load} title={tr("Tải lại", "Reload")}>
              {loading ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />} {tr("Tải lại", "Reload")}
            </button>
          </div>
          <table className="fs-table">
            <thead>
              <tr>
                <th>{tr("Họ và tên", "Full name")}</th>
                <th>{tr("Trạng thái", "Status")}</th>
                <th>{tr("Hôm nay", "Today")}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {data.members.length === 0 ? (
                <tr><td colSpan={4} className="fs-empty">{tr("Chưa có cụ nào được phân.", "No elderly assigned yet.")}</td></tr>
              ) : (
                data.members.map((m) => (
                  <tr key={m.elderlyId}>
                    <td>
                      <p className="fs-nm" style={{ margin: 0 }}>{m.fullName}</p>
                      {m.allergies && <p className="fs-alg"><TriangleAlert size={12} /> {tr("Dị ứng", "Allergies")}: {m.allergies}</p>}
                    </td>
                    <td>
                      <span className={`fs-tg ${STATUS_TONE[m.status]}`}>{statusLabel(m.status)}</span>
                      <div style={{ fontSize: 12, color: "#64748b", marginTop: 4 }}>{time(m.checkInAt)} → {time(m.checkOutAt)}</div>
                    </td>
                    <td>
                      <span className="fs-tg mu">{tr(`${m.entries} ghi nhận`, `${m.entries} entries`)}</span>
                      {m.hasVitals && <span className="fs-tg in">{tr("Đã đo chỉ số", "Vitals taken")}</span>}
                      {m.medicalDone && <span className="fs-tg ac">{tr("Y tế xong", "Medical done")}</span>}
                      {m.closed && <span className="fs-tg ok">{tr("Đã chốt", "Closed")}</span>}
                    </td>
                    <td>
                      {onNavigate && <button className="fs-go" onClick={() => onNavigate("carelog")}>{tr("Ghi nhật ký", "Write log")} <ArrowRight size={14} /></button>}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="fs-side">
          <div className="fh-card fh-qm">
            <div className="fh-ch">
              <i><LayoutGrid size={22} /></i>
              <div><b>{tr("Việc cần làm nhanh", "Quick actions")}</b><small>{tr("Đi thẳng tới chức năng hay dùng", "Jump to frequently used features")}</small></div>
            </div>
            <div className="fh-qlist">
              {quick.map((q) => (
                <button key={q.tab} className="fh-qa" onClick={() => onNavigate?.(q.tab)}>
                  <span><q.icon size={18} /></span>{q.label}
                  {q.badge ? <em className="fs-tg bad" style={{ marginLeft: "auto", fontStyle: "normal" }}>{q.badge}</em> : null}
                </button>
              ))}
            </div>
          </div>

          <div className="fh-card">
            <div className="fh-ch"><Pill size={22} /><b>{tr("Liều thuốc sắp tới", "Upcoming doses")}</b></div>
            {data.doses.next.length === 0 ? (
              <p className="fs-empty">{tr("Không còn liều chờ.", "No pending doses.")}</p>
            ) : (
              data.doses.next.map((d) => {
                const late = new Date(d.scheduledAt).getTime() < Date.now() - 30 * 60000;
                return (
                  <div key={d.medicationRecordId} className={`fs-dose${late ? " late" : ""}`}>
                    <span className="tm">{time(d.scheduledAt)}</span>
                    <div><p>{d.elderlyName}</p><small>{d.medicationName}</small></div>
                    {late && <span className="fs-tg bad">{tr("Quá giờ", "Overdue")}</span>}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>
    </>
  );
}

export default StaffOverviewView;
