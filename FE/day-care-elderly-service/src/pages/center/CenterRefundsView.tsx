import React, { useCallback, useEffect, useState } from "react";
import billingApiService, { formatCurrency } from "../../services/billingApiService";
import type { PendingRefundDto } from "../../services/billingApiService";

const CenterRefundsView: React.FC = () => {
  const [items, setItems] = useState<PendingRefundDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await billingApiService.getPendingRefunds();
      if (!response.success) throw new Error(response.message || "Không tải được yêu cầu hoàn tiền.");
      setItems(response.data ?? []);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không tải được yêu cầu hoàn tiền.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const complete = async (refund: PendingRefundDto) => {
    if (!window.confirm(`Chỉ xác nhận sau khi trung tâm đã chuyển ${formatCurrency(refund.refundAmount)} cho gia đình của ${refund.elderlyName}.`)) return;
    const reference = window.prompt("Nhập mã giao dịch chuyển khoản để lưu đối soát:");
    if (!reference?.trim()) return;

    setBusyId(refund.registrationId);
    setNotice("");
    setError("");
    try {
      const response = await billingApiService.completeRefund(refund.registrationId, reference.trim());
      if (!response.success) throw new Error(response.message || "Không thể ghi nhận khoản hoàn tiền.");
      setNotice(`Đã ghi nhận hoàn ${formatCurrency(refund.refundAmount)} cho ${refund.familyName}.`);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không thể ghi nhận khoản hoàn tiền.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <header className="rounded-2xl border border-slate-200 bg-white p-6">
        <p className="text-xs font-bold uppercase tracking-wide text-violet-700">Đối soát thanh toán</p>
        <h2 className="mt-1 text-2xl font-bold text-slate-900">Yêu cầu hoàn tiền</h2>
        <p className="mt-2 text-sm text-slate-600">Chuyển khoản ngoài hệ thống, sau đó nhập mã giao dịch để cập nhật trạng thái cho gia đình.</p>
      </header>

      {notice && <div role="status" className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm text-teal-800">{notice}</div>}
      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {loading ? (
          <div className="p-12 text-center text-sm text-slate-500">Đang tải yêu cầu…</div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center">
            <p className="font-semibold text-slate-800">Không có yêu cầu hoàn tiền đang chờ</p>
            <p className="mt-1 text-sm text-slate-500">Các yêu cầu mới sẽ xuất hiện tại đây.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Gia đình / Người cao tuổi</th>
                  <th className="px-4 py-3">Đăng ký</th>
                  <th className="px-4 py-3 text-right">Phí giữ chỗ</th>
                  <th className="px-4 py-3 text-right">Cần hoàn</th>
                  <th className="px-4 py-3">Ngày yêu cầu</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => (
                  <tr key={item.registrationId} className="align-top">
                    <td className="px-4 py-4">
                      <p className="font-semibold text-slate-900">{item.familyName}</p>
                      <p className="text-xs text-slate-500">{item.familyPhone || "Chưa có số điện thoại"}</p>
                      <p className="mt-2 text-sm text-slate-700">{item.elderlyName} · {item.packageName}</p>
                      <p className="mt-2 text-xs text-slate-600">Nhận hoàn: {item.refundAccountName || "Chưa có tên"} · {item.refundAccountNumber || "Chưa có số tài khoản"} · {item.refundBankName || "Chưa có ngân hàng"}</p>
                      {item.cancellationReason && <p className="mt-1 text-xs text-slate-500">Lý do: {item.cancellationReason}</p>}
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-600">
                      <p className="font-mono font-semibold text-slate-800">{item.registrationCode}</p>
                      <p className="mt-1">Hóa đơn {item.invoiceNo}</p>
                      <p className="mt-1">Đã thu {formatCurrency(item.totalAmount)}</p>
                    </td>
                    <td className="px-4 py-4 text-right font-medium text-amber-700">{formatCurrency(item.cancellationFeeAmount)}</td>
                    <td className="px-4 py-4 text-right font-bold text-violet-800">{formatCurrency(item.refundAmount)}</td>
                    <td className="px-4 py-4 text-xs text-slate-600">{new Date(item.cancellationRequestedAt).toLocaleString("vi-VN")}</td>
                    <td className="px-4 py-4 text-right">
                      <button type="button" disabled={busyId === item.registrationId} onClick={() => void complete(item)} className="rounded-lg bg-teal-600 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50">
                        {busyId === item.registrationId ? "Đang lưu…" : "Đã chuyển khoản"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

export default CenterRefundsView;
