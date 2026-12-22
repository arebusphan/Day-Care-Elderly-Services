import { useLiveRefresh } from "../../services/useLiveRefresh";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  ArrowRight, Building2, CalendarDays, ClipboardCheck, ClipboardList, FileText, LayoutGrid, Loader2, MessageSquare,
  Package, Pill, RefreshCw, Siren, TriangleAlert, UserCheck, Users, CalendarCheck, ChartColumn,
} from "lucide-react";
import overviewService from "../../services/overviewService";
import type { CenterDashboard } from "../../services/overviewService";
import { useLanguage } from "../../i18n/LanguageContext";

const PLAN_VI: Record<string, string> = { Draft: "Bản nháp", ReadyToReview: "Chờ duyệt", Confirmed: "Đã xác nhận", Published: "Đã công bố" };
const PLAN_EN: Record<string, string> = { Draft: "Draft", ReadyToReview: "Pending review", Confirmed: "Confirmed", Published: "Published" };
const SEV_VI: Record<string, string> = { Low: "Thấp", Medium: "Trung bình", High: "Cao", Critical: "Nghiêm trọng" };
const SEV_EN: Record<string, string> = { Low: "Low", Medium: "Medium", High: "High", Critical: "Critical" };

function Bar({ label, value, max, color }: { label: string; value: number; max: number; color?: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="fs-rb">
      <div className="fs-rl"><span>{label}</span><b>{value}/{max}</b></div>
      <div className="fs-rt"><i style={{ width: `${pct}%`, background: color }} /></div>
    </div>
  );
}

/** F-15: tổng quan vận hành trong ngày cho Quản lý trung tâm */
export function CenterOverviewView({ onNavigate }: { onNavigate?: (tab: string) => void }) {
  const { tr, lang, locale } = useLanguage();
  const [data, setData] = useState<CenterDashboard | null>(null);
  const [loading, setLoading] = useState(false);

  const dateLong = (d: string) =>
    new Date(d.slice(0, 10) + "T00:00:00").toLocaleDateString(locale, { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
  const dateShort = (d: string) => new Date(d.slice(0, 10) + "T00:00:00").toLocaleDateString(locale, { day: "2-digit", month: "2-digit" });

  const load = async () => {
    setLoading(true);
    try {
      const res = await overviewService.centerDashboard();
      if (res.data) setData(res.data);
    } catch {
      toast.error(tr("Không tải được tổng quan.", "Could not load the overview."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useLiveRefresh(["attendance", "incidents", "health"], load);

  if (!data) {
    return <p className="py-10 text-center text-sm text-muted-foreground">{loading ? tr("Đang tải...", "Loading...") : tr("Chưa có dữ liệu.", "No data yet.")}</p>;
  }
  const a = data.attendance;
  const m = data.medication;
  const planName = (s: string) => (lang === "en" ? PLAN_EN : PLAN_VI)[s] ?? s;
  const sevName = (s: string) => (lang === "en" ? SEV_EN : SEV_VI)[s] ?? s;
  const pendingReq = data.pendingStaffRequests;
  const alertParts: string[] = [];
  if (data.incidents.open > 0) alertParts.push(tr(`${data.incidents.open} sự cố đang mở`, `${data.incidents.open} open incident(s)`));
  if (pendingReq > 0) alertParts.push(tr(`${pendingReq} đơn nghỉ / đổi ca chờ duyệt`, `${pendingReq} leave / shift-swap request(s) to review`));
  if (m.overdue > 0) alertParts.push(tr(`${m.overdue} liều thuốc quá giờ`, `${m.overdue} overdue dose(s)`));
  const alertTarget = data.incidents.open > 0 ? "incidents" : pendingReq > 0 ? "staff-requests" : "attendance";

  const quick: { tab: string; icon: typeof Users; label: string; badge?: number }[] = [
    { tab: "daily-planning", icon: CalendarCheck, label: tr("Lập kế hoạch ngày mai", "Plan tomorrow") },
    { tab: "staff-requests", icon: FileText, label: tr("Duyệt đơn nghỉ / đổi ca", "Review leave / swap requests"), badge: pendingReq },
    { tab: "incidents", icon: Siren, label: tr("Xem sự cố đang mở", "View open incidents"), badge: data.incidents.open },
    { tab: "messages", icon: MessageSquare, label: tr("Tin nhắn gia đình", "Family messages") },
    { tab: "reports", icon: ChartColumn, label: tr("Xem báo cáo", "View reports") },
  ];

  return (
    <>
      {alertParts.length > 0 && (
        <div className="fs-alert" role="alert">
          <TriangleAlert size={20} />
          <span><b>{alertParts[0]}</b>{alertParts.length > 1 ? ", " + alertParts.slice(1).join(tr(" và ", " and ")) : ""}.</span>
          {onNavigate && <button onClick={() => onNavigate(alertTarget)}>{tr("Xử lý ngay →", "Handle now →")}</button>}
        </div>
      )}

      <section className="fh-hero">
        <div className="fh-profile">
          <div className="fh-pic"><Building2 size={38} /></div>
          <div>
            <small>{tr("NGÀY LÀM VIỆC", "WORKING DAY")}</small>
            <b>{dateLong(data.date)}</b>
            <span style={{ opacity: 0.92, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <ClipboardList size={15} />{tr("Kế hoạch hôm nay", "Today's plan")}: <u className="fs-pl" style={{ textDecoration: "none" }}>{data.plan ? planName(data.plan.status) : tr("Chưa lập", "Not created")}</u>
            </span>
            <span style={{ opacity: 0.92, display: "flex", alignItems: "center", gap: 6, marginTop: 2, flexWrap: "wrap" }}>
              <CalendarDays size={15} />{tr("Ngày kế tiếp", "Next day")} {dateShort(data.nextPlan.date)}: <u className="fs-pl" style={{ textDecoration: "none" }}>{planName(data.nextPlan.status)}</u>
            </span>
          </div>
        </div>
        <div className="fh-stats s4">
          <div className="fh-stat">
            <div className="fh-lb"><span><Users size={16} /></span>{tr("Dự kiến đến", "Expected")}</div>
            <b className="big">{a.expected}</b>
            <em>{tr(`${a.absenceReported} báo vắng`, `${a.absenceReported} reported absent`)}</em>
          </div>
          <div className="fh-stat hl">
            <div className="fh-lb"><span><UserCheck size={16} /></span>{tr("Đang có mặt", "Present now")}</div>
            <b className="big">{a.present}</b>
            <em>{tr(`${a.checkedIn} đã đến · ${a.left} đã về`, `${a.checkedIn} arrived · ${a.left} left`)}</em>
          </div>
          <div className={`fh-stat${m.overdue > 0 ? " bad" : m.pending > 0 ? " warn" : ""}`}>
            <div className="fh-lb"><span><Pill size={16} /></span>{tr("Liều thuốc hôm nay", "Today's doses")}</div>
            <b className="big">{m.given}/{m.total}</b>
            <em>{tr(`${m.pending} chờ · ${m.refused} từ chối · ${m.missed} bỏ lỡ`, `${m.pending} pending · ${m.refused} refused · ${m.missed} missed`)}</em>
          </div>
          <div className={`fh-stat${data.incidents.open > 0 ? " bad" : ""}`}>
            <div className="fh-lb"><span><Siren size={16} /></span>{tr("Sự cố đang mở", "Open incidents")}</div>
            <b className="big">{data.incidents.open}</b>
            <em>{tr(`${data.incidents.today} sự cố phát sinh hôm nay`, `${data.incidents.today} new today`)}</em>
          </div>
        </div>
      </section>

      <section className="fh-cols">
        <div className="fs-main-col">
          <div className="fh-card">
            <div className="fh-ch">
              <ClipboardCheck size={22} /><b>{tr("Điểm danh & nhật ký", "Attendance & care logs")}</b>
              {onNavigate && <button className="fh-more" onClick={() => onNavigate("attendance")}>{tr("Xem điểm danh", "View attendance")} <ArrowRight size={15} /></button>}
            </div>
            <div className="fs-pad">
              <Bar label={tr("Đã đến / dự kiến", "Arrived / expected")} value={a.checkedIn} max={Math.max(a.expected, a.checkedIn)} />
              <Bar label={tr("Nhật ký đã chốt", "Care logs closed")} value={data.careLogs.closed} max={a.checkedIn} color="#2c6a8a" />
              <p className="fs-mut">{tr(`${data.careLogs.entries} ghi nhận nhật ký chăm sóc hôm nay`, `${data.careLogs.entries} care log entries today`)}</p>
            </div>
          </div>

          <div className="fh-card">
            <div className="fh-ch">
              <Pill size={22} /><b>{tr("Thuốc & sự cố", "Medication & incidents")}</b>
              <button className="fh-more" onClick={load} title={tr("Tải lại", "Reload")}>
                {loading ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />} {tr("Tải lại", "Reload")}
              </button>
            </div>
            <div className="fs-pad">
              <Bar label={tr("Đã cho uống", "Given")} value={m.given} max={m.total} />
              {m.overdue > 0
                ? <p className="fs-rd">{tr(`${m.overdue} liều quá giờ hơn 30 phút chưa ghi nhận`, `${m.overdue} dose(s) more than 30 minutes overdue and not recorded`)}</p>
                : <p className="fs-mut" style={{ marginBottom: 14 }}>{tr("Không có liều quá giờ.", "No overdue doses.")}</p>}
              <p className="fs-sv">{tr("Sự cố mở theo mức độ", "Open incidents by severity")}</p>
              <div>
                {data.incidents.openBySeverity.length === 0 ? (
                  <span className="fs-mut">{tr("Không có", "None")}</span>
                ) : (
                  data.incidents.openBySeverity.map((s) => (
                    <span key={s.severity} className={`fs-tg ${s.severity === "Critical" || s.severity === "High" ? "bad" : "in"}`}>{sevName(s.severity)}: {s.count}</span>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="fs-side">
          <div className="fh-card fh-qm">
            <div className="fh-ch">
              <i><LayoutGrid size={22} /></i>
              <div><b>{tr("Việc quản lý nhanh", "Quick actions")}</b><small>{tr("Đi thẳng tới chức năng hay dùng", "Jump to frequently used features")}</small></div>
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
            <div className="fh-ch"><Package size={22} /><b>{tr("Vật tư sắp hết", "Low-stock supplies")}</b></div>
            {data.supplies.lowStock.length === 0 ? (
              <p className="fs-empty">{tr("Không có vật tư sắp hết.", "No low-stock supplies.")}</p>
            ) : (
              data.supplies.lowStock.slice(0, 5).map((s) => (
                <div key={s.supplyId} className="fs-sup"><span>{s.supplyName}</span><b>{s.quantityInStock}/{s.minimumStock} {s.unit}</b></div>
              ))
            )}
            {data.supplies.expiringIn30Days > 0 && (
              <p className="fs-mut fs-pad">{tr(`${data.supplies.expiringIn30Days} vật tư hết hạn trong 30 ngày`, `${data.supplies.expiringIn30Days} supply item(s) expire within 30 days`)}</p>
            )}
          </div>
        </div>
      </section>
    </>
  );
}

export default CenterOverviewView;
