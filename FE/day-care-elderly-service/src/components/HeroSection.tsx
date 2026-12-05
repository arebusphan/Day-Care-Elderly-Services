import { ArrowRight, CheckCircle2, HeartHandshake, ShieldCheck } from "lucide-react";
import bannerImage from "../assets/homepage-banner.jpg";

export default function HeroSection() {
  return (
    <section id="home" className="home-hero">
      <div className="home-container hero-grid">
        <div className="hero-copy">
          <span className="section-kicker"><HeartHandshake size={16} /> Chăm sóc ban ngày, an tâm mỗi ngày</span>
          <h1>Để mỗi ngày của ông bà <span>thêm vui khỏe.</span></h1>
          <p className="hero-description">
            Một không gian ấm áp để người lớn tuổi được chăm sóc chu đáo, gặp gỡ bạn bè và tận hưởng những hoạt động ý nghĩa — để gia đình an tâm khi bận rộn.
          </p>
          <div className="hero-actions">
            <a className="button button-primary" href="#services">Khám phá dịch vụ <ArrowRight size={18} /></a>
            <a className="button button-quiet" href="#contact">Tìm hiểu thêm</a>
          </div>
          <div className="hero-promises" aria-label="Cam kết chăm sóc">
            <span><CheckCircle2 size={17} /> Tôn trọng và tận tâm</span>
            <span><ShieldCheck size={17} /> Môi trường an toàn</span>
          </div>
        </div>
        <div className="hero-visual">
          <img className="hero-photo" src={bannerImage} alt="Người cao tuổi và nhân viên chăm sóc tại trung tâm" />
          <div className="hero-photo-caption">
            <span className="caption-heart"><HeartHandshake size={21} /></span>
            <span><strong>Chăm sóc bằng sự thấu hiểu</strong><small>Niềm vui nhỏ, mỗi ngày trọn vẹn</small></span>
          </div>
          <span className="hero-sparkle" aria-hidden="true">✳</span>
        </div>
      </div>
      <div className="hero-bottom-note"><span /> Cùng gia đình vun đắp tuổi già an vui</div>
    </section>
  );
}
