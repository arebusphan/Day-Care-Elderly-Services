import { ArrowRight, HeartHandshake, Sparkles, UsersRound } from "lucide-react";
import activityImage from "../assets/activity-making.jpg";
import caregiverImage from "../assets/caregiver-support.jpg";
import communityImage from "../assets/outdoor-community.jpg";

const services = [
  {
    title: "Chăm sóc tận tâm",
    description: "Đồng hành trong sinh hoạt thường ngày với sự nhẹ nhàng, tôn trọng và thấu hiểu.",
    image: caregiverImage,
    imageAlt: "Nhân viên y tế trò chuyện cùng người cao tuổi",
    icon: HeartHandshake,
    tag: "Quan tâm mỗi ngày",
  },
  {
    title: "Hoạt động bổ ích",
    description: "Cùng nhau làm thủ công, rèn luyện trí nhớ và khám phá những niềm vui mới.",
    image: activityImage,
    imageAlt: "Người cao tuổi tham gia hoạt động làm bánh cùng nhân viên",
    icon: Sparkles,
    tag: "Vui khỏe tinh thần",
  },
  {
    title: "Kết nối bạn bè",
    description: "Trò chuyện, thư giãn và chia sẻ những phút giây ấm áp trong không gian xanh.",
    image: communityImage,
    imageAlt: "Người cao tuổi trò chuyện cùng nhau ngoài trời",
    icon: UsersRound,
    tag: "Thêm bạn, thêm vui",
  },
];

export default function ServiceSection() {
  return (
    <section id="services" className="services-section section-anchor">
      <div className="home-container">
        <div className="section-heading section-heading-centered">
          <span className="section-kicker">Dịch vụ của chúng tôi</span>
          <h2>Một ngày vui khỏe, <span>đủ đầy yêu thương.</span></h2>
          <p>Chương trình chăm sóc cân bằng giữa sức khỏe, hoạt động và những kết nối thân tình.</p>
        </div>
        <div className="service-grid">
          {services.map(({ title, description, image, imageAlt, icon: Icon, tag }, index) => (
            <article className="service-card" key={title}>
              <div className="service-image-wrap">
                <img src={image} alt={imageAlt} loading="lazy" />
                <span className="service-index">0{index + 1}</span>
              </div>
              <div className="service-card-body">
                <div className="service-card-top"><span className="service-icon"><Icon size={19} /></span><span className="service-tag">{tag}</span></div>
                <h3>{title}</h3>
                <p>{description}</p>
                <a className="text-link" href="#contact">Tìm hiểu thêm <ArrowRight size={16} /></a>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
