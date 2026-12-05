import { ArrowRight, Clock3, Heart, Mail, MapPin, Phone, Sun } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function Footer() {
  const { openAuthModal } = useAuth();

  return (
    <footer id="contact" className="site-footer section-anchor">
      <div className="home-container">
        <div className="footer-callout">
          <div>
            <span className="footer-kicker"><Heart size={15} fill="currentColor" /> Kết nối cùng DayCare</span>
            <h2>Để gia đình thêm an tâm, mỗi ngày.</h2>
            <p>Tạo tài khoản để bắt đầu kết nối và đồng hành cùng người thân.</p>
          </div>
          <button type="button" className="button button-light" onClick={() => openAuthModal("register")}>Bắt đầu ngay <ArrowRight size={17} /></button>
        </div>
        <div className="footer-contact">
          <div className="footer-contact-heading">
            <h3>Thông tin liên hệ</h3>
            <span>Thông tin minh họa</span>
          </div>
          <div className="footer-contact-grid">
            <div className="footer-contact-item">
              <span className="footer-contact-icon"><MapPin size={18} /></span>
              <span><strong>Địa chỉ</strong><small>Số 00, Đường An Nhiên, TP. Thủ Đức, TP. Hồ Chí Minh</small></span>
            </div>
            <div className="footer-contact-item">
              <span className="footer-contact-icon"><Phone size={18} /></span>
              <span><strong>Hotline tư vấn</strong><small>0900 000 000</small></span>
            </div>
            <div className="footer-contact-item">
              <span className="footer-contact-icon"><Mail size={18} /></span>
              <span><strong>Email</strong><small>tuvan@daycare.example</small></span>
            </div>
            <div className="footer-contact-item">
              <span className="footer-contact-icon"><Clock3 size={18} /></span>
              <span><strong>Giờ hoạt động</strong><small>Thứ Hai – Thứ Bảy, 07:00 – 17:00</small></span>
            </div>
          </div>
        </div>
        <div className="footer-bottom">
          <a className="footer-brand" href="#home"><span><Sun size={19} /></span> DayCare</a>
          <p>Chăm sóc ban ngày bằng sự tận tâm và thấu hiểu.</p>
          <small>© {new Date().getFullYear()} DayCare. Đồng hành cùng gia đình Việt.</small>
        </div>
      </div>
    </footer>
  );
}
