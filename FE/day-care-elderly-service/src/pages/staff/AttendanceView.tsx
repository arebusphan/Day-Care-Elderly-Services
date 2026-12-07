import React, { useCallback, useEffect, useMemo, useState } from "react";
import attendanceService from "../../services/attendanceService";
import { HANDOVER_DIRECTION_LABEL, HANDOVER_STATUS } from "../../services/attendanceService";
import type { AttendanceDetail, AttendanceItem, HandoverDirection, HomeHandover } from "../../services/attendanceService";
import staffAssignmentService from "../../services/staffAssignmentService";
import type { ElderlyInGroup } from "../../services/staffAssignmentService";
import CheckoutDialog from "./CheckoutDialog";
import CorrectAttendanceDialog from "./CorrectAttendanceDialog";
import shuttleService, { coversDirection } from "../../services/shuttleService";
import type { ShuttleDirection } from "../../services/shuttleService";

const localDate = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; };
const time = (value: string | null) => value ? new Date(value).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }) : "—";
const AttendanceView: React.FC = () => {
  const [date] = useState(localDate());
  const [attendance, setAttendance] = useState<AttendanceItem[]>([]);
  const [assigned, setAssigned] = useState<ElderlyInGroup[]>([]);
  const [present, setPresent] = useState<AttendanceItem[]>([]);
  const [history, setHistory] = useState<AttendanceItem[]>([]);
  const [detail, setDetail] = useState<AttendanceDetail | null>(null);
  const [historyPerson, setHistoryPerson] = useState<ElderlyInGroup | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  // BR-30: check-out qua dialog xác minh người đón
  const [checkoutPerson, setCheckoutPerson] = useState<ElderlyInGroup | null>(null);
  const [correctItem, setCorrectItem] = useState<AttendanceItem | null>(null);
  // BR-HO: bàn giao tại nhà khi đi xe đưa đón
  const [handovers, setHandovers] = useState<HomeHandover[]>([]);
  const [shuttle, setShuttle] = useState<Map<number, ShuttleDirection>>(new Map());
  const usesShuttle = (elderlyId: number, d: "Pickup" | "Dropoff") => {
    const dir = shuttle.get(elderlyId);
    return !!dir && coversDirection(dir, d);
  };

  const reload = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [all, group] = await Promise.all([attendanceService.getByDate(localDate()), staffAssignmentService.getMyCareGroup(localDate())]);
      const people = group.data?.elderlyList ?? [];
      // API điểm danh trả về cả trung tâm: chỉ giữ cụ thuộc nhóm nhân viên phụ trách hôm nay
      const mine = new Set(people.map(p => p.elderlyId));
      const list = all.filter(x => mine.has(x.elderlyId));
      setAttendance(list);
      setAssigned(people);
      setHandovers((await attendanceService.getHomeHandovers(localDate()).catch(() => [])).filter(x => mine.has(x.elderlyId) && x.direction === "Pickup"));
      // Cụ có đăng ký đưa đón đã duyệt hôm nay → mới hiện nút đón / trả tại nhà
      setShuttle(new Map(((await shuttleService.today().catch(() => null))?.data ?? []).map(s => [s.elderlyId, s.direction] as const)));
      if (date === localDate()) setPresent((await attendanceService.getPresentToday()).filter(x => mine.has(x.elderlyId)));
      else setPresent(list.filter(x => x.checkInAt && !x.checkOutAt));
    } catch (err: any) { setError(err?.response?.data?.message || "Không tải được danh sách điểm danh."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);

  const byElderly = useMemo(() => new Map(attendance.map(item => [item.elderlyId, item])), [attendance]);
  const doAction = async (person: ElderlyInGroup, action: "in" | "out") => {
    setBusyId(person.elderlyId); setError(""); setNotice("");
    try {
      if (action === "in") await attendanceService.checkIn(person.elderlyId);
      else await attendanceService.checkOut(person.elderlyId);
      setNotice(`${action === "in" ? "Check-in" : "Check-out"} ${person.fullName} thành công.`);
      await reload();
    } catch (err: any) { setError(err?.response?.data?.message || `Không thể ${action === "in" ? "check-in" : "check-out"} người cao tuổi.`); }
    finally { setBusyId(null); }
  };
  const handoverOf = (elderlyId: number, direction: HandoverDirection) =>
    handovers.find(h => h.elderlyId === elderlyId && h.direction === direction);
  const markHandover = async (person: ElderlyInGroup, direction: HandoverDirection) => {
    const what = direction === "Pickup" ? `đã đón ${person.fullName} tại nhà` : `đã trả ${person.fullName} về nhà`;
    if (!window.confirm(`Xác nhận ${what}? Gia đình sẽ nhận thông báo để xác nhận.`)) return;
    setBusyId(person.elderlyId); setError(""); setNotice("");
    try {
      await attendanceService.createHomeHandover(person.elderlyId, direction);
      setNotice(`Đã ghi nhận: ${what}. Đang chờ gia đình xác nhận.`);
      await reload();
    } catch (err: any) { setError(err?.response?.data?.message || "Không ghi nhận được bàn giao tại nhà."); }
    finally { setBusyId(null); }
  };
  const handoverCell = (elderlyId: number) => {
    const list = (["Pickup"] as const).map(d => handoverOf(elderlyId, d)).filter(Boolean) as HomeHandover[];
    if (list.length === 0) return <span className="text-slate-400">—</span>;
    return <div className="space-y-1">{list.map(h => <div key={h.handoverId} className="text-xs"><span className="font-medium">{HANDOVER_DIRECTION_LABEL[h.direction]} {time(h.handedAt)}</span> <span className={`ml-1 rounded-full px-2 py-0.5 font-semibold ${HANDOVER_STATUS[h.confirmStatus].className}`}>{HANDOVER_STATUS[h.confirmStatus].label}</span>{h.disputeReason && <p className="mt-0.5 text-rose-600">Lý do: {h.disputeReason}</p>}</div>)}</div>;
  };
  const openDetail = async (item: AttendanceItem) => {
    try { setDetail(await attendanceService.getDetail(item.attendanceId)); }
    catch (err: any) { setError(err?.response?.data?.message || "Không tải được chi tiết điểm danh."); }
  };
  const openHistory = async (person: ElderlyInGroup) => {
    setHistoryPerson(person); setHistory([]);
    try { setHistory(await attendanceService.getHistory(person.elderlyId)); }
    catch (err: any) { setError(err?.response?.data?.message || "Không tải được lịch sử điểm danh."); }
  };

  return <div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-lg font-bold text-slate-900">Điểm danh người cao tuổi</h2><p className="mt-1 text-sm text-slate-500">Danh sách người được phân công trong hôm nay.</p></div><span className="rounded-lg bg-teal-50 px-3 py-2 text-sm font-semibold text-teal-700">Hôm nay · {new Date().toLocaleDateString("vi-VN")}</span></div>
    {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}{notice && <div role="status" className="rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm text-teal-800">{notice}</div>}
    <div className="grid gap-4 sm:grid-cols-3"><div className="rounded-xl border bg-white p-4"><p className="text-xs text-slate-500">Được phân công</p><b className="text-2xl">{assigned.length}</b></div><div className="rounded-xl border bg-white p-4"><p className="text-xs text-slate-500">Đã check-in</p><b className="text-2xl">{attendance.filter(a=>a.checkInAt).length}</b></div><div className="rounded-xl border bg-white p-4"><p className="text-xs text-slate-500">Đang có mặt</p><b className="text-2xl">{present.length}</b></div></div>
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white"><div className="border-b px-4 py-3"><h3 className="font-semibold">Danh sách điểm danh trong ngày</h3><p className="mt-1 text-xs text-slate-500">Người cao tuổi được phân công trong ngày đã chọn</p></div>{loading?<p className="p-5 text-sm text-slate-500">Đang tải…</p>:assigned.length===0?<p className="p-8 text-center text-sm text-slate-500">Không có người cao tuổi được phân công ngày này.</p>:<div className="overflow-x-auto"><table className="w-full min-w-[1050px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-4 py-3">Người cao tuổi</th><th className="px-4 py-3">Check-in</th><th className="px-4 py-3">Check-out</th><th className="px-4 py-3">Trạng thái</th><th className="px-4 py-3">Đưa đón tại nhà</th><th className="px-4 py-3">Thao tác</th></tr></thead><tbody className="divide-y">{assigned.map(person=>{const item=byElderly.get(person.elderlyId);return <tr key={person.elderlyId}><td className="px-4 py-3 font-medium">{person.fullName}</td><td className="px-4 py-3">{time(item?.checkInAt??null)}</td><td className="px-4 py-3">{time(item?.checkOutAt??null)}</td><td className="px-4 py-3">{!item?"Chưa điểm danh":item.checkOutAt?(item.isDropoffConfirmationRequired?(item.dropoffConfirmStatus==="Pending"?"Chờ gia đình xác nhận":item.dropoffConfirmStatus==="Confirmed"?"Gia đình đã xác nhận":"Tự xác nhận (quá hạn)"):"Đã check-out"):"Đang có mặt"}</td><td className="px-4 py-3">{handoverCell(person.elderlyId)}</td><td className="px-4 py-3"><div className="flex flex-wrap gap-2">{!item&&usesShuttle(person.elderlyId,"Pickup")&&!handoverOf(person.elderlyId,"Pickup")&&<button disabled={busyId===person.elderlyId} onClick={()=>void markHandover(person,"Pickup")} className="rounded-md border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 disabled:opacity-50">🚐 Đã đón tại nhà</button>}{!item?<button disabled={busyId===person.elderlyId} onClick={()=>void doAction(person,"in")} className="rounded-md bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">{busyId===person.elderlyId?"Đang xử lý…":"Check-in"}</button>:!item.checkOutAt?<button disabled={busyId===person.elderlyId} onClick={()=>setCheckoutPerson(person)} className="rounded-md bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Check-out</button>:<button onClick={()=>void openDetail(item)} className="rounded-md border px-3 py-1.5 text-xs">Chi tiết</button>}{item&&<button onClick={()=>setCorrectItem(item)} className="rounded-md border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800">Sửa</button>}<button onClick={()=>void openHistory(person)} className="rounded-md border px-3 py-1.5 text-xs">Lịch sử</button></div></td></tr>;})}</tbody></table></div>}
    </section>
    {attendance.length>0&&<section className="rounded-xl border bg-white p-4"><h3 className="font-semibold">Chi tiết điểm danh hôm nay</h3><div className="mt-3 space-y-2">{attendance.map(item=><button key={item.attendanceId} onClick={()=>void openDetail(item)} className="flex w-full flex-wrap justify-between gap-2 rounded-lg border p-3 text-left hover:bg-slate-50"><span className="font-medium">{item.elderlyName}</span><span className="text-sm text-slate-500">Vào {time(item.checkInAt)} · Ra {time(item.checkOutAt)}</span></button>)}</div></section>}
    {detail&&<div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onMouseDown={e=>{if(e.target===e.currentTarget)setDetail(null);}}><section className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-5 shadow-xl"><div className="flex justify-between"><h3 className="text-lg font-bold">Chi tiết điểm danh · {detail.elderlyName}</h3><button onClick={()=>setDetail(null)} aria-label="Đóng">✕</button></div><dl className="mt-4 grid grid-cols-2 gap-3 text-sm"><dt>Ngày</dt><dd>{detail.attendanceDate}</dd><dt>Check-in</dt><dd>{time(detail.checkInAt)}</dd><dt>Check-out</dt><dd>{time(detail.checkOutAt)}</dd><dt>Trạng thái</dt><dd>{detail.status}</dd></dl><div className="mt-4 flex justify-end"><button onClick={()=>{setCorrectItem(detail);setDetail(null);}} className="rounded-md border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800">Sửa giờ</button></div></section></div>}
    {historyPerson&&<div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onMouseDown={e=>{if(e.target===e.currentTarget)setHistoryPerson(null);}}><section className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-xl bg-white p-5 shadow-xl"><div className="flex justify-between"><h3 className="text-lg font-bold">Lịch sử điểm danh · {historyPerson.fullName}</h3><button onClick={()=>setHistoryPerson(null)} aria-label="Đóng">✕</button></div>{history.length===0?<p className="py-8 text-center text-sm text-slate-500">Chưa có lịch sử điểm danh.</p>:<ul className="mt-4 divide-y">{history.map(item=><li key={item.attendanceId} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><span>{new Date(`${item.attendanceDate}T00:00:00`).toLocaleDateString("vi-VN")}</span><span>Vào {time(item.checkInAt)} · Ra {time(item.checkOutAt)}</span><button onClick={()=>{setHistoryPerson(null);void openDetail(item);}} className="text-teal-700 hover:underline">Chi tiết</button></li>)}</ul>}</section></div>}
    <CheckoutDialog person={checkoutPerson} defaultToShuttle={!!checkoutPerson && usesShuttle(checkoutPerson.elderlyId,"Dropoff")} onClose={()=>setCheckoutPerson(null)} onDone={()=>{setNotice(`Check-out ${checkoutPerson?.fullName ?? ""} thành công.`);void reload();}} />
    <CorrectAttendanceDialog item={correctItem} onClose={()=>setCorrectItem(null)} onDone={()=>{setNotice(`Đã sửa điểm danh ${correctItem?.elderlyName ?? ""}.`);void reload();}} />
  </div>;
};

export default AttendanceView;
