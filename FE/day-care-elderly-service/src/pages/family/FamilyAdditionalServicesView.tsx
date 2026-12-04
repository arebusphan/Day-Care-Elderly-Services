import React, { useEffect, useState } from "react";
import { ArrowRight, Bus, HeartHandshake, MessageCircle, Utensils } from "lucide-react";
import FamilyShuttlePanel from "./FamilyShuttlePanel";
import elderlyService from "../../services/elderlyService";
import type { ElderlyProfileDto } from "../../types/elderly";

interface Props {
  onNavigateToMessages: () => void;
}

const FamilyAdditionalServicesView: React.FC<Props> = ({ onNavigateToMessages }) => {
  const [elderly, setElderly] = useState<ElderlyProfileDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    elderlyService.getMyElderlyProfiles()
      .then((response) => {
        if (response.success && response.data) setElderly(response.data);
        else setError(response.message || "Không tải được hồ sơ người thân.");
      })
      .catch(() => setError("Không tải được hồ sơ người thân."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="rounded-2xl border border-teal-100 bg-gradient-to-br from-teal-50 to-white p-6 sm:p-8">
        <p className="text-xs font-bold uppercase tracking-wide text-teal-700">Hỗ trợ thêm cho gia đình</p>
        <h2 className="mt-1 text-2xl font-bold text-slate-900">Dịch vụ bổ sung</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Đăng ký xe đưa đón, lưu ý hỗ trợ di chuyển, hoặc trao đổi nhu cầu ăn uống và chăm sóc riêng. Trung tâm xác nhận khả năng phục vụ và chi phí trước khi áp dụng.</p>
      </header>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start gap-3">
            <span className="rounded-xl bg-teal-50 p-3 text-teal-700"><Bus size={20} /></span>
            <div>
              <h3 className="font-bold text-slate-900">Xe đưa đón</h3>
              <p className="mt-1 text-sm leading-5 text-slate-600">Chọn chiều đón/trả, địa chỉ và nhu cầu xe lăn hoặc hỗ trợ lên xuống xe.</p>
            </div>
          </div>
          <p className="mt-3 text-xs text-slate-500">Trung tâm sẽ xác nhận tuyến xe và phí trước khi duyệt.</p>
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start gap-3">
            <span className="rounded-xl bg-amber-50 p-3 text-amber-700"><Utensils size={20} /></span>
            <div>
              <h3 className="font-bold text-slate-900">Dinh dưỡng theo nhu cầu</h3>
              <p className="mt-1 text-sm leading-5 text-slate-600">Trao đổi về dị ứng, thức ăn mềm, chế độ ăn theo bệnh nền hoặc yêu cầu dinh dưỡng đặc biệt.</p>
            </div>
          </div>
          <button type="button" onClick={onNavigateToMessages} className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-teal-700 hover:text-teal-800">Trao đổi với trung tâm <ArrowRight size={15} /></button>
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:col-span-2">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="rounded-xl bg-violet-50 p-3 text-violet-700"><HeartHandshake size={20} /></span>
              <div>
                <h3 className="font-bold text-slate-900">Hỗ trợ sinh hoạt cá nhân</h3>
                <p className="mt-1 max-w-2xl text-sm leading-5 text-slate-600">Yêu cầu hỗ trợ di chuyển, ăn uống, vệ sinh cá nhân hoặc nhắc thuốc trong ngày. Trung tâm sẽ xác nhận phương án và phụ phí nếu có.</p>
              </div>
            </div>
            <button type="button" onClick={onNavigateToMessages} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm font-semibold text-teal-800 hover:bg-teal-100"><MessageCircle size={16} /> Gửi yêu cầu</button>
          </div>
        </article>
      </section>

      {loading && <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Đang tải hồ sơ…</div>}
      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}
      {!loading && !error && <FamilyShuttlePanel elderly={elderly.map((person) => ({ elderlyId: person.elderlyId, fullName: person.fullName, address: person.address }))} />}
    </div>
  );
};

export default FamilyAdditionalServicesView;
