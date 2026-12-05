import { ArrowUpRight, Heart, HeartPulse, UsersRound } from "lucide-react";
import aboutImage from "../assets/about-care.jpg";

export default function AboutSection() {
  return (
    <section id="about" className="about-section section-anchor">
      <div className="home-container about-grid">
        <div className="about-copy">
          <span className="section-kicker">Về DayCare</span>
          <h2>Chăm sóc chu đáo, <span>gắn kết yêu thương.</span></h2>
          <p>
            DayCare mang đến một nơi thân thuộc để người lớn tuổi được quan tâm, vận động nhẹ nhàng và sẻ chia cùng mọi người. Mỗi hoạt động đều hướng đến sức khỏe, niềm vui và sự tự tin trong cuộc sống hằng ngày.
          </p>
          <p>
            Gia đình có thể an tâm khi người thân luôn được chăm sóc và kết nối trong suốt ngày dài.
          </p>
          <div className="about-values">
            <div><span className="value-icon"><HeartPulse size={19} /></span><span><strong>Quan tâm sức khỏe</strong><small>Chăm sóc phù hợp từng người</small></span></div>
            <div><span className="value-icon"><UsersRound size={19} /></span><span><strong>Gần gũi cộng đồng</strong><small>Thêm bạn vui, thêm tiếng cười</small></span></div>
          </div>
          <a className="text-link" href="#services">Tìm hiểu cách chúng tôi chăm sóc <ArrowUpRight size={17} /></a>
        </div>
        <div className="about-visual">
          <img src={aboutImage} alt="Nhân viên chăm sóc trò chuyện thân tình cùng người cao tuổi" loading="lazy" />
          <div className="about-photo-note"><Heart size={17} fill="currentColor" /><span>Ân cần trong từng khoảnh khắc</span></div>
          <div className="about-photo-number"><strong>01</strong><span>Người thân<br />luôn là ưu tiên</span></div>
        </div>
      </div>
    </section>
  );
}
