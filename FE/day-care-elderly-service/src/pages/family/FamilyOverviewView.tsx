import { useLiveRefresh } from "../../services/useLiveRefresh";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Activity, AlertTriangle, HeartPulse, Loader2, Package, Pill, RefreshCw } from "lucide-react";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import overviewService, { MEMBER_STATUS_LABEL } from "../../services/overviewService";
import type { FamilyOverview, MemberStatus } from "../../services/overviewService";
import { useLanguage } from "../../i18n/LanguageContext";

const STATUS_EN: Record<MemberStatus, string> = { Present: "At the center", Left: "Gone home", NotArrived: "Not arrived", Absent: "Absent" };

const STATUS_VARIANT: Record<MemberStatus, "secondary" | "outline" | "ghost" | "destructive"> = {
  Present: "secondary",
  Left: "outline",
  NotArrived: "ghost",
  Absent: "destructive",
};

/** "Hôm nay của người thân": trạng thái, hoạt động mới nhất, chỉ số, thuốc, sự cố, gói */
export function FamilyOverviewView({ onNavigate }: { onNavigate?: (tab: string) => void }) {
  const { tr, lang, locale } = useLanguage();
  const time = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }) : "—");
  const formatDateVN = (d: string) => new Date(d.slice(0, 10) + "T00:00:00").toLocaleDateString(locale, { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
  const [data, setData] = useState<FamilyOverview | null>(null);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await overviewService.familyOverview();
      if (res.data) setData(res.data);
    } catch {
      toast.error(tr("Không tải được tổng quan.","Could not load the overview."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const id = window.setInterval(load, 60_000);
    return () => window.clearInterval(id);
  }, []);
  useLiveRefresh(["attendance", "incidents", "health"], load);

  if (!data) return <p className="py-10 text-center text-sm text-muted-foreground">{loading ? tr("Đang tải...","Loading...") : tr("Chưa có dữ liệu.","No data yet.")}</p>;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>{tr("Hôm nay của người thân","Your relatives today")}</CardTitle>
          <CardDescription>
            {formatDateVN(data.date)} · {data.unreadNotifications} {tr("thông báo chưa đọc","unread notifications")} · {tr("tự cập nhật mỗi phút","auto-refreshes every minute")}
          </CardDescription>
          <CardAction>
            <Button variant="outline" size="icon" onClick={load} title={tr("Tải lại","Reload")}>
              {loading ? <Loader2 className="animate-spin" /> : <RefreshCw />}
            </Button>
          </CardAction>
        </CardHeader>
      </Card>

      {data.members.length === 0 ? (
        <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">{tr("Bạn chưa có hồ sơ người thân nào.","You have no relative profiles yet.")}</CardContent></Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {data.members.map((m) => (
            <Card key={m.elderlyId} size="sm">
              <CardHeader>
                <CardTitle className="flex flex-wrap items-center gap-2">
                  {m.fullName}
                  <Badge variant={STATUS_VARIANT[m.status]}>{lang === "en" ? STATUS_EN[m.status] : MEMBER_STATUS_LABEL[m.status]}</Badge>
                </CardTitle>
                <CardDescription>
                  {tr("Đến","In")} {time(m.checkInAt)} · {tr("Về","Out")} {time(m.checkOutAt)}
                  {m.pickupName && ` · ${tr("Người đón","Picked up by")}: ${m.pickupName}`}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex items-start gap-2">
                  <Activity className="mt-0.5 size-4 text-emerald-600" />
                  <div>
                    <p className="font-medium">{m.entriesToday} {tr("hoạt động được ghi nhận hôm nay","activities recorded today")}</p>
                    {m.latestActivity && (
                      <p className="text-xs text-muted-foreground">
                        {tr("Mới nhất","Latest")} {time(m.latestActivity.recordedAt)}: {m.latestActivity.description}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <HeartPulse className="mt-0.5 size-4 text-rose-500" />
                  <p>
                    {m.latestVitals ? (
                      <>
                        {tr("Chỉ số lúc","Vitals at")} {time(m.latestVitals.recordedAt)}
                        {m.latestVitals.bloodPressure && <> · {tr("HA","BP")} <b>{m.latestVitals.bloodPressure}</b></>}
                        {m.latestVitals.bloodGlucose != null && <> · {tr("Đường huyết","Glucose")} <b>{m.latestVitals.bloodGlucose}</b></>}
                      </>
                    ) : (
                      <span className="text-muted-foreground">{tr("Chưa đo chỉ số hôm nay","No vitals measured today")}</span>
                    )}
                  </p>
                </div>
                <div className="flex items-start gap-2">
                  <Pill className="mt-0.5 size-4 text-sky-600" />
                  <p>{tr("Thuốc","Medication")}: {m.doses.given}/{m.doses.total} {tr("liều đã uống","doses taken")}{m.doses.pending > 0 && ` · ${m.doses.pending} ${tr("liều chờ","pending")}`}</p>
                </div>
                {m.openIncidents.length > 0 && (
                  <div className="flex items-start gap-2 rounded-md bg-rose-50 p-2 text-rose-800">
                    <AlertTriangle className="mt-0.5 size-4" />
                    <p>{m.openIncidents.length} {tr("sự cố đang xử lý","incident(s) being handled")}: {m.openIncidents.map((i) => i.incidentType).join(", ")}</p>
                  </div>
                )}
                <div className="flex items-start gap-2">
                  <Package className="mt-0.5 size-4 text-slate-500" />
                  <p className="text-xs">
                    {m.packages.length === 0
                      ? tr("Chưa có gói đang hoạt động","No active package")
                      : m.packages.map((p) => `${p.packageName}${p.endDate ? ` (${tr("đến","until")} ${new Date(p.endDate + "T00:00:00").toLocaleDateString(locale)})` : ""}`).join("; ")}
                    {m.upcomingAbsences.length > 0 && ` · ${tr("Báo vắng","Absences")}: ${m.upcomingAbsences.map((d) => d.slice(8, 10) + "/" + d.slice(5, 7)).join(", ")}`}
                  </p>
                </div>
                {onNavigate && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button variant="outline" size="sm" onClick={() => onNavigate("health_tracking")}>{tr("Xem nhật ký & sức khỏe","View care log & health")}</Button>
                    <Button variant="outline" size="sm" onClick={() => onNavigate("attendence")}>{tr("Điểm danh / báo vắng","Attendance / report absence")}</Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export default FamilyOverviewView;
