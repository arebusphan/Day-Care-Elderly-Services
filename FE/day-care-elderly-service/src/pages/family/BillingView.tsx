import React, { useState, useEffect, useMemo } from "react";
import { billingApiService, formatCurrency, type AdditionalServiceCharge } from "../../services/billingApiService";
import type { InvoiceRecord } from "../../types/billing";
import { PAYMENT_METHOD_LABEL, label } from "../../lib/labels";

const INVOICE_STATUS: Record<InvoiceRecord["status"], { label: string; className: string }> = {
  paid: { label: "✓ Đã thanh toán", className: "bg-emerald-100 text-emerald-800 border-emerald-200" },
  pending: { label: "Chờ thanh toán", className: "bg-amber-100 text-amber-800 border-amber-200" },
  refundPending: { label: "Chờ hoàn tiền", className: "bg-violet-100 text-violet-800 border-violet-200" },
  partiallyRefunded: { label: "Đã hoàn một phần", className: "bg-teal-100 text-teal-800 border-teal-200" },
  refunded: { label: "Đã hoàn tiền", className: "bg-teal-100 text-teal-800 border-teal-200" },
  cancelled: { label: "Đã hủy", className: "bg-slate-100 text-slate-600 border-slate-200" },
};

interface BillingViewProps {
  onNavigateToServices?: () => void;
}

export const BillingView: React.FC<BillingViewProps> = ({ onNavigateToServices }) => {
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [addonCharges, setAddonCharges] = useState<AdditionalServiceCharge[]>([]);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<"all" | "paid" | "pending" | "refund">("all");
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [actionMessage, setActionMessage] = useState("");
  const [cancellingId, setCancellingId] = useState<number | null>(null);

  useEffect(() => {
    const loadInvoices = async () => {
      setIsLoading(true);
      try {
        const [res, addonRes] = await Promise.all([billingApiService.getInvoices(), billingApiService.getAdditionalServiceCharges()]);
        if (res.success && res.data) {
          setInvoices(res.data);
        }
        if (addonRes.success && addonRes.data) setAddonCharges(addonRes.data);
      } catch (err) {
        console.error("Lỗi khi tải danh sách hóa đơn:", err);
      } finally {
        setIsLoading(false);
      }
    };
    loadInvoices();
  }, []);

  // Lọc danh sách hóa đơn theo tìm kiếm và trạng thái
  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      const matchSearch =
        inv.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
        inv.registrationCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
        inv.elderlyName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        inv.packageName.toLowerCase().includes(searchTerm.toLowerCase());

      const isRefund = ["refundPending", "partiallyRefunded", "refunded"].includes(inv.status);
      const matchStatus = statusFilter === "all" || (statusFilter === "refund" ? isRefund : inv.status === statusFilter);
      return matchSearch && matchStatus;
    });
  }, [invoices, searchTerm, statusFilter]);


  const handlePrint = () => {
    window.print();
  };

  const handleCancelRegistration = async (invoice: InvoiceRecord) => {
    setActionMessage("");
    setCancellingId(invoice.registrationId);
    try {
      const quoteResponse = await billingApiService.getCancellationQuote(invoice.registrationId);
      if (!quoteResponse.success || !quoteResponse.data) {
        throw new Error(quoteResponse.message || "Không tính được số tiền hoàn.");
      }

      const quote = quoteResponse.data;
      const nextService = quote.nextServiceAt
        ? new Date(quote.nextServiceAt).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" })
        : "Không còn lượt sắp tới";
      const cancellationDeadline = quote.cancellationDeadline
        ? new Date(quote.cancellationDeadline).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" })
        : "Không áp dụng";
      const approved = window.confirm(
        `Hủy đăng ký ${invoice.registrationCode}?\n\nLượt tiếp theo: ${nextService}\nHạn hủy trước ít nhất 24 giờ: ${cancellationDeadline}\nPhí giữ chỗ: ${formatCurrency(quote.cancellationFeeAmount)}\nPhần đã sử dụng: ${formatCurrency(quote.usedAmount)}\nDự kiến hoàn: ${formatCurrency(quote.refundAmount)}\n\nTrung tâm sẽ chuyển khoản khoản hoàn và cập nhật trạng thái tại đây.`
      );
      if (!approved) return;

      let refundDestination: { refundBankName?: string; refundAccountName?: string; refundAccountNumber?: string } = {};
      if (quote.refundAmount > 0) {
        const refundBankName = window.prompt("Tên ngân hàng nhận tiền hoàn (ví dụ: Vietcombank):")?.trim();
        if (!refundBankName) return;
        const refundAccountName = window.prompt("Tên chủ tài khoản nhận tiền hoàn:")?.trim();
        if (!refundAccountName) return;
        const refundAccountNumber = window.prompt("Số tài khoản nhận tiền hoàn:")?.replace(/\s/g, "");
        if (!refundAccountNumber || !/^\d{6,34}$/.test(refundAccountNumber)) {
          throw new Error("Số tài khoản cần có từ 6 đến 34 chữ số.");
        }
        refundDestination = { refundBankName, refundAccountName, refundAccountNumber };
      }

      const result = await billingApiService.cancelRegistration(invoice.registrationId, "", refundDestination);
      if (!result.success || !result.data) {
        throw new Error(result.message || "Không thể hủy đăng ký.");
      }
      setActionMessage(`${result.data.message} Số tiền hoàn: ${formatCurrency(result.data.refundAmount)}.`);
      setSelectedInvoice(null);
      const refreshed = await billingApiService.getInvoices();
      if (refreshed.success && refreshed.data) setInvoices(refreshed.data);
    } catch (error) {
      setActionMessage(error instanceof Error ? error.message : "Không thể xử lý yêu cầu hủy.");
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-md">
            Tài chính & chi phí
          </span>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight mt-1">
            Hóa đơn & lịch sử giao dịch
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Quản lý phiếu thu, hóa đơn điện tử và các khoản thanh toán gói dịch vụ bán trú cho người thân.
          </p>
        </div>

        {onNavigateToServices && (
          <button
            onClick={onNavigateToServices}
            className="px-5 py-2.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-sm transition whitespace-nowrap self-start sm:self-auto cursor-pointer"
          >
            + Đăng ký gói dịch vụ mới
          </button>
        )}
      </div>


      {actionMessage && <div role="status" className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800">{actionMessage}</div>}

      {addonCharges.length > 0 && <section className="overflow-hidden rounded-2xl border border-amber-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-100 bg-amber-50 px-5 py-4">
          <div><h3 className="font-bold text-amber-950">Chi phí dịch vụ bổ sung đã sử dụng</h3><p className="mt-1 text-xs text-amber-800">Các dịch vụ staff ghi nhận sẽ chờ thanh toán; sau khi trung tâm xác nhận đã thu, khoản phí được lưu trong lịch sử bên dưới.</p></div>
          <div className="rounded-xl bg-white px-3 py-2 text-right"><p className="text-[10px] font-semibold uppercase text-amber-700">Còn chờ thanh toán</p><p className="font-black text-amber-950">{formatCurrency(addonCharges.filter(charge => charge.paymentStatus !== "Paid").reduce((sum, charge) => sum + charge.amount, 0))}</p></div>
        </div>
        <div className="divide-y divide-slate-100">{addonCharges.map(charge => <div key={charge.careLogId} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div><p className="font-semibold text-slate-800">{charge.serviceName} <span className="font-normal text-slate-500">· {charge.elderlyName}</span></p><p className="mt-0.5 text-xs text-slate-500">Sử dụng {new Date(charge.usedAt).toLocaleString("vi-VN")}{charge.paymentStatus === "Paid" && charge.paidAt ? ` · Đã thu ${new Date(charge.paidAt).toLocaleString("vi-VN")}` : ""}{charge.paymentNote ? ` · ${charge.paymentNote}` : ""}</p></div>
          <div className="flex items-center gap-3"><span className="font-bold text-slate-900">{formatCurrency(charge.amount)}</span><span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${charge.paymentStatus === "Paid" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-900"}`}>{charge.paymentStatus === "Paid" ? "Đã thanh toán" : "Chờ thanh toán"}</span></div>
        </div>)}</div>
      </section>}

      {/* Thanh tìm kiếm và bộ lọc */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Ô tìm kiếm */}
        <div className="relative flex-1">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm theo mã hóa đơn, mã đăng ký, tên cụ, gói dịch vụ..."
            className="w-full pl-9 pr-4 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50/50"
          />
          <span className="absolute left-3 top-2.5 text-xs text-slate-400">🔍</span>
        </div>

        {/* Bộ lọc trạng thái */}
        <div className="flex items-center gap-1.5 self-start sm:self-auto">
          <button
            onClick={() => setStatusFilter("all")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              statusFilter === "all"
                ? "bg-slate-800 text-white shadow-2xs"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            Tất Cả ({invoices.length})
          </button>
          <button
            onClick={() => setStatusFilter("paid")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              statusFilter === "paid"
                ? "bg-emerald-600 text-white shadow-2xs"
                : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
            }`}
          >
            Đã thanh toán
          </button>
          <button
            onClick={() => setStatusFilter("pending")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              statusFilter === "pending"
                ? "bg-amber-600 text-white shadow-2xs"
                : "bg-amber-50 text-amber-700 hover:bg-amber-100"
            }`}
          >
            Chờ xử lý
          </button>
          <button
            onClick={() => setStatusFilter("refund")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${statusFilter === "refund" ? "bg-violet-600 text-white shadow-2xs" : "bg-violet-50 text-violet-700 hover:bg-violet-100"}`}
          >
            Hoàn tiền
          </button>
        </div>
      </div>

      {/* Danh sách hóa đơn */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-sm text-slate-500">Đang tải hóa đơn...</div>
        ) : filteredInvoices.length === 0 ? (
          <div className="p-12 text-center text-slate-500">
            <p className="text-base font-bold text-slate-700">Không tìm thấy hóa đơn nào</p>
            <p className="text-xs text-slate-400 mt-1">
              Bạn chưa có giao dịch nào phù hợp với bộ lọc tìm kiếm.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px] font-bold">
                <tr>
                  <th className="py-3 px-4">Mã hóa đơn / ngày</th>
                  <th className="py-3 px-4">Người thân thụ hưởng</th>
                  <th className="py-3 px-4">Gói & loại phòng</th>
                  <th className="py-3 px-4">Hình thức</th>
                  <th className="py-3 px-4 text-right">Tổng tiền</th>
                  <th className="py-3 px-4 text-center">Trạng thái</th>
                  <th className="py-3 px-4 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-blue-50/30 transition">
                    <td className="py-3.5 px-4">
                      <span className="font-bold text-blue-700 font-mono text-xs block">
                        {inv.id}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Mã ĐK: <b className="text-slate-600">{inv.registrationCode}</b>
                      </span>
                      <span className="text-[11px] text-slate-400 block mt-0.5">
                        {inv.createdAt}
                      </span>
                    </td>

                    <td className="py-3.5 px-4">
                      <span className="font-bold text-slate-900 block">{inv.elderlyName}</span>
                      {inv.relationship && (
                        <span className="text-[11px] text-slate-500">
                          Quan hệ: <b>{inv.relationship}</b>
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-4">
                      <span className="font-semibold text-slate-800 block">
                        Gói {inv.packageName}
                      </span>
                      <span className="text-[11px] text-slate-500 block">
                        {inv.roomTypeLabel}
                      </span>
                    </td>

                    <td className="py-3.5 px-4">
                      <span className="font-medium text-slate-700 block">
                        {inv.serviceTypeLabel}
                      </span>
                      {inv.datesDescription && (
                        <span className="text-[11px] text-slate-400 block mt-0.5">
                          {inv.datesDescription}
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      <span className="font-black text-sm text-blue-700">
                        {formatCurrency(inv.totalAmount)}
                      </span>
                      <span className="text-[10px] text-slate-400 block mt-0.5">
                        {inv.paymentMethod}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-center">
                      <span className={`inline-block rounded-full border px-2.5 py-1 text-[10px] font-bold ${INVOICE_STATUS[inv.status].className}`}>
                        {INVOICE_STATUS[inv.status].label}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-center">
                      <button
                        onClick={() => setSelectedInvoice(inv)}
                        className="px-3 py-1.5 text-xs font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition cursor-pointer"
                      >
                        Xem phiếu thu
                      </button>
                      {inv.canCancel && (
                        <button
                          type="button"
                          disabled={cancellingId === inv.registrationId}
                          onClick={() => void handleCancelRegistration(inv)}
                          className="ml-2 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg transition disabled:opacity-50"
                        >
                          {cancellingId === inv.registrationId ? "Đang hủy…" : "Hủy / hoàn phí"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ================= MODAL XEM CHI TIẾT PHIẾU THU / HÓA ĐƠN ================= */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-blue-600 to-blue-700 p-5 text-white flex items-center justify-between flex-shrink-0">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-200">
                  Phiếu thu điện tử / hóa đơn dịch vụ
                </span>
                <h3 className="text-xl font-black mt-0.5">
                  {selectedInvoice.id}
                </h3>
              </div>
              <button
                onClick={() => setSelectedInvoice(null)}
                className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center font-bold text-base transition cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Modal Body (Nội dung hóa đơn) */}
            <div className="p-6 overflow-y-auto space-y-6 text-xs text-slate-700 font-sans">
              {/* Header Trung tâm */}
              <div className="flex flex-col sm:flex-row justify-between items-start border-b border-slate-200 pb-4 gap-2">
                <div>
                  <h4 className="text-base font-black text-slate-900 uppercase">
                    Trung tâm chăm sóc người cao tuổi ban ngày
                  </h4>
                  <p className="text-slate-500 mt-0.5">
                    Địa chỉ: Số 123 Đường Hạnh Phúc, Quận Cầu Giấy, Hà Nội
                  </p>
                  <p className="text-slate-500">Hotline: 1900 6868 | Email: contact@daycare-elderly.vn</p>
                </div>
                <div className="text-left sm:text-right">
                  <span className="text-[11px] text-slate-400 block">Số chứng từ VAT:</span>
                  <span className="font-mono font-bold text-slate-800">
                    {selectedInvoice.invoiceVatNo || "VAT-2026-ONLINE"}
                  </span>
                  <span className="text-[11px] text-slate-400 block mt-1">Ngày lập:</span>
                  <span className="font-bold text-slate-800">{selectedInvoice.createdAt}</span>
                </div>
              </div>

              {/* Thông tin khách hàng & người cao tuổi */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <span className="text-[11px] text-slate-400 font-semibold uppercase block">
                    Người cao tuổi thụ hưởng:
                  </span>
                  <span className="font-bold text-slate-900 text-sm mt-0.5 block">
                    {selectedInvoice.elderlyName}
                  </span>
                  {selectedInvoice.relationship && (
                    <span className="text-slate-500">
                      Mối quan hệ: <b>{selectedInvoice.relationship}</b>
                    </span>
                  )}
                </div>

                <div>
                  <span className="text-[11px] text-slate-400 font-semibold uppercase block">
                    Mã đăng ký dịch vụ:
                  </span>
                  <span className="font-mono font-black text-blue-700 text-sm mt-0.5 block">
                    {selectedInvoice.registrationCode}
                  </span>
                  <span className="text-slate-500">
                    Phương thức: <b>{label(PAYMENT_METHOD_LABEL, selectedInvoice.paymentMethod)}</b>
                  </span>
                </div>
              </div>

              {/* Bảng kê chi phí */}
              <div>
                <h5 className="font-bold text-slate-900 uppercase tracking-wider mb-2 text-xs">
                  Chi tiết các khoản phí
                </h5>
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left">
                    <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                      <tr>
                        <th className="p-3">Khoản mục dịch vụ</th>
                        <th className="p-3 text-center">Thời gian / số lượng</th>
                        <th className="p-3 text-right">Thành tiền</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <tr>
                        <td className="p-3">
                          <span className="font-bold text-slate-800 block">
                            Gói Chăm Sóc {selectedInvoice.packageName}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {selectedInvoice.serviceTypeLabel} ({selectedInvoice.datesDescription})
                          </span>
                        </td>
                        <td className="p-3 text-center font-semibold">
                          {selectedInvoice.totalDays} ngày
                        </td>
                        <td className="p-3 text-right font-bold text-slate-800">
                          {formatCurrency(selectedInvoice.packagePrice)}
                        </td>
                      </tr>

                      {selectedInvoice.supportSurcharge > 0 && (
                        <tr>
                          <td className="p-3">
                            <span className="font-semibold text-slate-800 block">
                              Phụ phí hỗ trợ vận động tăng cường
                            </span>
                            <span className="text-[11px] text-slate-500">
                              Chăm sóc di chuyển chuyên biệt theo tình trạng sức khỏe
                            </span>
                          </td>
                          <td className="p-3 text-center font-semibold">
                            {selectedInvoice.totalDays} ngày
                          </td>
                          <td className="p-3 text-right font-bold text-amber-700">
                            + {formatCurrency(selectedInvoice.supportSurcharge)}
                          </td>
                        </tr>
                      )}

                      {selectedInvoice.roomSurcharge > 0 && (
                        <tr>
                          <td className="p-3">
                            <span className="font-semibold text-slate-800 block">
                              Phụ phí khu nghỉ trưa yên tĩnh
                            </span>
                            <span className="text-[11px] text-slate-500">
                              Khu nghỉ trưa yên tĩnh hơn
                            </span>
                          </td>
                          <td className="p-3 text-center font-semibold">
                            {selectedInvoice.totalDays} ngày
                          </td>
                          <td className="p-3 text-right font-bold text-amber-700">
                            + {formatCurrency(selectedInvoice.roomSurcharge)}
                          </td>
                        </tr>
                      )}
                      {(selectedInvoice.additionalServices || []).map((service, index) => (
                        <tr key={`${service.serviceName}-${index}`}>
                          <td className="p-3"><span className="font-semibold text-slate-800 block">{service.serviceName}</span><span className="text-[11px] text-slate-500">{formatCurrency(service.priceAmount)} / {service.priceUnit}</span></td>
                          <td className="p-3 text-center font-semibold">{service.quantity}</td>
                          <td className="p-3 text-right font-bold text-teal-700">+ {formatCurrency(service.totalAmount)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-slate-50 font-bold border-t-2 border-slate-200 text-sm">
                      <tr>
                        <td colSpan={2} className="p-3 text-right text-slate-800">
                          TỔNG THANH TOÁN (ĐÃ GỒM VAT):
                        </td>
                        <td className="p-3 text-right text-blue-700 font-black text-base">
                          {formatCurrency(selectedInvoice.totalAmount)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {selectedInvoice.refundStatus !== "None" && (
                <div className="mt-4 rounded-xl border border-violet-200 bg-violet-50 p-4 text-sm">
                  <h5 className="font-bold text-violet-900">Hủy đăng ký & hoàn tiền</h5>
                  <p className="mt-1 text-slate-700">Phí giữ chỗ: <b>{formatCurrency(selectedInvoice.cancellationFeeAmount)}</b></p>
                  <p className="text-slate-700">Số tiền hoàn: <b>{formatCurrency(selectedInvoice.refundAmount)}</b></p>
                  {selectedInvoice.refundStatus === "Pending" && <p className="mt-1 text-violet-800">Đang chờ trung tâm chuyển khoản.</p>}
                  {selectedInvoice.refundStatus === "Completed" && <p className="mt-1 text-teal-800">Đã chuyển khoản{selectedInvoice.refundCompletedAt ? ` ngày ${selectedInvoice.refundCompletedAt}` : ""}{selectedInvoice.refundTransferReference ? ` · Mã giao dịch ${selectedInvoice.refundTransferReference}` : ""}.</p>}
                  {selectedInvoice.refundStatus === "NoRefund" && <p className="mt-1 text-slate-600">Không còn phần phí chưa sử dụng để hoàn.</p>}
                </div>
              )}

              {/* Dấu xác nhận điện tử */}
              <div className="flex justify-between items-center pt-4 border-t border-slate-100">
                <div className="text-slate-500 text-[11px]">
                  <p>Trạng thái: <b>{INVOICE_STATUS[selectedInvoice.status].label}</b></p>
                  <p>Hóa đơn điện tử có giá trị pháp lý lưu trữ tại trung tâm.</p>
                </div>
                <div className="text-center p-3 border border-emerald-300 bg-emerald-50 rounded-xl text-emerald-800">
                  <span className="text-[10px] font-bold uppercase block tracking-wider">
                    Xác nhận ký số điện tử
                  </span>
                  <span className="font-bold text-xs">TRUNG TÂM DAY CARE</span>
                  <span className="text-[10px] block text-emerald-600 mt-0.5">
                    {selectedInvoice.createdAt}
                  </span>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-3 flex-shrink-0">
              {selectedInvoice.canCancel && (
                <button
                  type="button"
                  disabled={cancellingId === selectedInvoice.registrationId}
                  onClick={() => void handleCancelRegistration(selectedInvoice)}
                  className="mr-auto px-4 py-2 font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl transition disabled:opacity-50"
                >
                  Hủy / xem tiền hoàn
                </button>
              )}
              <button
                onClick={handlePrint}
                className="px-4 py-2 font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-xl transition cursor-pointer"
              >
                In phiếu thu
              </button>
              <button
                onClick={() => setSelectedInvoice(null)}
                className="px-5 py-2 font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BillingView;
