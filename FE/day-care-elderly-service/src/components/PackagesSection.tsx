import { Activity, ArrowRight, Brain, HeartHandshake, HeartPulse, ShieldCheck } from "lucide-react";
import type { LucideIcon } from "lucide-react";

type CarePackage = {
  name: string;
  category: string;
  description: string;
  priceThreeDays: number;
  priceFiveDays: number;
  icon: LucideIcon;
  features: string[];
};

const packages: CarePackage[] = [
  {
    name: "Cơ bản",
    category: "Bán trú hằng ngày",
    description: "Cho người cao tuổi cần môi trường sinh hoạt an toàn và giao lưu ban ngày.",
    priceThreeDays: 3_840_000,
    priceFiveDays: 6_400_000,
    icon: HeartHandshake,
    features: ["Chăm sóc bán trú 07:00–17:00", "Bữa sáng, bữa trưa và bữa phụ", "Theo dõi sức khỏe cơ bản"],
  },
  {
    name: "Phục hồi chức năng",
    category: "Phục hồi vận động",
    description: "Hỗ trợ vận động, thăng bằng và luyện tập theo kế hoạch phù hợp.",
    priceThreeDays: 5_400_000,
    priceFiveDays: 9_000_000,
    icon: Activity,
    features: ["Vật lý trị liệu theo lịch", "Dụng cụ tập phù hợp", "Báo cáo tiến triển hằng tuần"],
  },
  {
    name: "Sa sút trí tuệ",
    category: "Hỗ trợ nhận thức",
    description: "Lịch sinh hoạt ổn định và hoạt động hỗ trợ người suy giảm trí nhớ.",
    priceThreeDays: 6_000_000,
    priceFiveDays: 10_000_000,
    icon: Brain,
    features: ["Lịch sinh hoạt ổn định", "Hoạt động kích thích nhận thức", "Khu sinh hoạt có kiểm soát"],
  },
  {
    name: "Sau tai biến",
    category: "Chăm sóc sau tai biến",
    description: "Chăm sóc ban ngày kết hợp hỗ trợ vận động và sinh hoạt thường ngày.",
    priceThreeDays: 7_200_000,
    priceFiveDays: 12_000_000,
    icon: HeartPulse,
    features: ["Hỗ trợ vận động và di chuyển", "Theo dõi sức khỏe theo kế hoạch", "Điều chỉnh bữa ăn phù hợp"],
  },
  {
    name: "Chăm sóc tăng cường",
    category: "Hỗ trợ sinh hoạt",
    description: "Dành cho người cần hỗ trợ nhiều hơn trong sinh hoạt cá nhân.",
    priceThreeDays: 8_400_000,
    priceFiveDays: 14_000_000,
    icon: ShieldCheck,
    features: ["Hỗ trợ ăn uống và di chuyển", "Kế hoạch chăm sóc cá nhân", "Cập nhật tình hình cho gia đình"],
  },
];

const formatPrice = (amount: number) => `${new Intl.NumberFormat("vi-VN").format(amount)}đ`;

export default function PackagesSection() {
  return (
    <section id="packages" className="packages-section section-anchor">
      <div className="home-container">
        <div className="section-heading section-heading-centered">
          <span className="section-kicker">Các gói chăm sóc</span>
          <h2>Chọn chương trình <span>phù hợp với gia đình.</span></h2>
          <p>Mỗi gói được xây dựng theo nhu cầu chăm sóc khác nhau, từ sinh hoạt ban ngày đến hỗ trợ chuyên biệt.</p>
        </div>
        <div className="package-grid">
          {packages.map(({ name, category, description, priceThreeDays, priceFiveDays, icon: Icon, features }, index) => (
            <article className={`package-card package-card-${index + 1}${index === 0 ? " package-card-featured" : ""}`} key={name}>
              <div className="package-card-heading">
                <span className="package-icon"><Icon size={20} /></span>
                <span className="package-category">{category}</span>
              </div>
              <h3>{name}</h3>
              <p className="package-description">{description}</p>
              <div className="package-price-list">
                <div><span>3 buổi / tuần</span><strong>{formatPrice(priceThreeDays)}<small>/tháng</small></strong></div>
                <div><span>5 buổi / tuần</span><strong>{formatPrice(priceFiveDays)}<small>/tháng</small></strong></div>
              </div>
              <div className="package-details">
                <h4>Quyền lợi trong gói</h4>
                <ul className="package-features">
                  {features.map((feature) => <li key={feature}><span>✓</span>{feature}</li>)}
                </ul>
              </div>
              <a className="package-link" href="#contact">Tư vấn gói này <ArrowRight size={15} /></a>
            </article>
          ))}
        </div>
        <div className="packages-note">
          <p>Mức phí tham khảo theo lịch 3 hoặc 5 buổi mỗi tuần. Chi phí có thể thay đổi theo lịch đăng ký và nhu cầu hỗ trợ.</p>
          <a className="button button-primary" href="#contact">Tư vấn gói phù hợp <ArrowRight size={17} /></a>
        </div>
      </div>
    </section>
  );
}
