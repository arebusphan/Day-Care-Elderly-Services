import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Banknote, Loader2, RefreshCw } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import StatCard from "../../components/StatCard";
import overviewService, { type CenterFinanceReport } from "../../services/overviewService";
import { localToday } from "../../lib/date";

const money = (amount: number) => `${amount.toLocaleString("vi-VN")} đ`;
const defaultFrom = () => {
  const date = new Date();
  date.setDate(date.getDate() - 29);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

export default function CenterFinanceReportView() {
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(localToday());
  const [data, setData] = useState<CenterFinanceReport | null>(null);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const response = await overviewService.centerFinanceReport(from, to);
      if (response.success && response.data) setData(response.data);
      else toast.error(response.message || "Không tải được báo cáo tài chính.");
    } catch (error) {
      toast.error((error as { response?: { data?: { message?: string } } })?.response?.data?.message || "Không tải được báo cáo tài chính.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Banknote className="size-5 text-emerald-600" /> Báo cáo tài chính trung tâm</CardTitle>
          <CardDescription>Doanh thu đã thanh toán theo gói chính và dịch vụ bổ sung, khoản hoàn tiền và giá trị vật tư y tế đã dùng.</CardDescription>
          <div className="flex flex-wrap items-center gap-2 pt-3">
            <Input aria-label="Từ ngày" type="date" className="w-40" value={from} max={to} onChange={(event) => setFrom(event.target.value)} />
            <span className="text-muted-foreground">đến</span>
            <Input aria-label="Đến ngày" type="date" className="w-40" value={to} min={from} max={localToday()} onChange={(event) => setTo(event.target.value)} />
            <Button onClick={() => void load()} disabled={loading}>{loading ? <Loader2 className="animate-spin" /> : <RefreshCw />}Xem báo cáo</Button>
          </div>
        </CardHeader>
      </Card>

      {loading && !data ? <div className="py-12 text-center text-sm text-slate-500">Đang tổng hợp số liệu…</div> : data && <>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Đã thu từ dịch vụ" value={money(data.totalPaid)} hint="Các khoản thanh toán thành công trong kỳ" tone="good" />
          <StatCard label="Đã hoàn tiền" value={money(data.refunds)} hint="Khoản hoàn hoàn tất trong kỳ" tone="warn" />
          <StatCard label="Doanh thu dịch vụ ròng" value={money(data.netServiceRevenue)} hint="Đã thu trừ tiền hoàn" />
          <StatCard label="Sau chi phí vật tư đã dùng" value={money(data.remainingAfterSupplies)} hint={`Vật tư y tế: ${money(data.medicalSupplyCost)}`} tone={data.remainingAfterSupplies >= 0 ? "good" : "warn"} />
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
          <Card>
            <CardHeader><CardTitle className="text-base">Doanh thu theo 5 gói chính</CardTitle><CardDescription>Phần thu của gói, không tính các dịch vụ bổ sung đã tách riêng.</CardDescription></CardHeader>
            <CardContent><Table><TableHeader><TableRow><TableHead>Gói dịch vụ</TableHead><TableHead className="text-right">Doanh thu</TableHead></TableRow></TableHeader><TableBody>
              {data.packageRevenue.length ? data.packageRevenue.map((item) => <TableRow key={item.name}><TableCell>{item.name}</TableCell><TableCell className="text-right font-semibold tabular-nums">{money(item.amount)}</TableCell></TableRow>) : <TableRow><TableCell colSpan={2} className="text-center text-muted-foreground">Chưa có doanh thu trong kỳ</TableCell></TableRow>}
            </TableBody></Table></CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Doanh thu dịch vụ bổ sung</CardTitle><CardDescription>Các dịch vụ bổ sung được chọn và thanh toán cùng gói.</CardDescription></CardHeader>
            <CardContent><Table><TableHeader><TableRow><TableHead>Dịch vụ</TableHead><TableHead className="text-right">Doanh thu</TableHead></TableRow></TableHeader><TableBody>
              {data.addOnRevenue.length ? data.addOnRevenue.map((item) => <TableRow key={item.name}><TableCell>{item.name}</TableCell><TableCell className="text-right font-semibold tabular-nums">{money(item.amount)}</TableCell></TableRow>) : <TableRow><TableCell colSpan={2} className="text-center text-muted-foreground">Chưa phát sinh dịch vụ bổ sung</TableCell></TableRow>}
            </TableBody></Table></CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader><CardTitle className="text-base">Giá trị vật tư y tế đã xuất và sử dụng</CardTitle><CardDescription>{data.supplyCostNote}</CardDescription></CardHeader>
          <CardContent><Table><TableHeader><TableRow><TableHead>Vật tư</TableHead><TableHead className="text-right">Số lượng</TableHead><TableHead className="text-right">Giá trị ước tính</TableHead></TableRow></TableHeader><TableBody>
            {data.suppliesUsed.length ? data.suppliesUsed.map((item) => <TableRow key={item.supplyId}><TableCell>{item.supplyName}</TableCell><TableCell className="text-right tabular-nums">{item.quantity.toLocaleString("vi-VN")} {item.unit}</TableCell><TableCell className="text-right font-semibold tabular-nums">{money(item.totalCost)}</TableCell></TableRow>) : <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground">Chưa có vật tư xuất dùng trong kỳ</TableCell></TableRow>}
          </TableBody></Table></CardContent>
        </Card>
      </>}
    </div>
  );
}
