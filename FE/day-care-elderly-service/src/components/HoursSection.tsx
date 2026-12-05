import { CalendarDays, Clock3, Sun, Sunset } from "lucide-react";

export default function HoursSection() {
  return (
    <section id="hours" className="hours-section section-anchor">
      <div className="home-container hours-layout">
        <div className="hours-copy">
          <span className="section-kicker"><Clock3 size={16} /> Giờ hoạt động</span>
          <h2>Trọn một ngày vui khỏe, <span>gia đình an tâm.</span></h2>
          <p>Chương trình bán trú đồng hành cùng người thân từ buổi sáng đến cuối ngày, với các hoạt động được sắp xếp theo lịch chăm sóc.</p>
          <div className="hours-note"><CalendarDays size={19} /><span>Chương trình hiện phục vụ từ thứ Hai đến thứ Bảy.</span></div>
        </div>

        <div className="hours-panel">
          <div className="hours-panel-heading">
            <span className="hours-panel-icon"><Clock3 size={19} /></span>
            <span><small>THỜI GIAN ĐÓN VÀ CHĂM SÓC</small><strong>Lịch hoạt động trong ngày</strong></span>
          </div>
          <div className="hours-times">
            <div><span>Thứ Hai – Thứ Bảy</span><strong>07:00 <i>đến</i> 17:00</strong></div>
            <div><span>Chủ nhật</span><strong className="hours-closed">Nghỉ</strong></div>
          </div>
          <div className="hours-activities">
            <div><span className="hours-activity-icon"><Sun size={17} /></span><span><strong>Buổi sáng</strong><small>09:00 – 10:30 · vận động và giao lưu</small></span></div>
            <div><span className="hours-activity-icon"><Sunset size={17} /></span><span><strong>Buổi chiều</strong><small>13:30 – 15:30 · hoạt động theo lịch gói</small></span></div>
          </div>
          <p className="hours-footnote">Thời gian sinh hoạt có thể thay đổi theo chương trình chăm sóc đã đăng ký.</p>
        </div>
      </div>
    </section>
  );
}
