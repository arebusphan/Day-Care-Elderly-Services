import { useState } from "react";
import { ChevronLeft, ChevronRight, Image as ImageIcon } from "lucide-react";
import communityImage from "../assets/community-gathering.jpg";
import gardenImage from "../assets/garden-care.jpg";
import groupImage from "../assets/group-gathering.jpg";
import celebrationImage from "../assets/tet-celebration.jpg";

const moments = [
  { image: communityImage, alt: "Người cao tuổi cùng sinh hoạt trong căn phòng sáng sủa", title: "Niềm vui khi được quây quần", text: "Một buổi gặp gỡ ấm cúng, nơi mọi người cùng sẻ chia câu chuyện mỗi ngày." },
  { image: groupImage, alt: "Người cao tuổi tham gia buổi sinh hoạt cộng đồng tại trung tâm", title: "Gắn kết trong những buổi sinh hoạt", text: "Cùng tham gia hoạt động tập thể, cổ vũ nhau và tạo nên nhiều kỷ niệm vui." },
  { image: gardenImage, alt: "Nhân viên chăm sóc đồng hành cùng người cao tuổi ngoài trời", title: "Thư giãn giữa không gian xanh", text: "Một chút nắng, bóng cây mát và sự đồng hành thân tình trong ngày." },
  { image: celebrationImage, alt: "Người cao tuổi và nhân viên cùng chụp ảnh trong không gian trang trí ngày Tết", title: "Lưu giữ mùa đoàn viên", text: "Những dịp lễ hội thêm ấm áp khi được ở bên bạn bè và những người thân thương." },
];

export default function BlogSection() {
  const [activeIndex, setActiveIndex] = useState(0);
  const activeMoment = moments[activeIndex];
  const move = (step: number) => setActiveIndex((current) => (current + step + moments.length) % moments.length);

  return (
    <section id="blog" className="moments-section section-anchor">
      <div className="home-container moments-layout">
        <div className="moments-intro">
          <span className="section-kicker"><ImageIcon size={16} /> Khoảnh khắc DayCare</span>
          <h2>Mỗi ngày đều có <span>điều đáng nhớ.</span></h2>
          <p>Niềm vui đôi khi đến từ những điều thật giản dị: một cuộc trò chuyện, một hoạt động cùng nhau hay một buổi chiều thư thái.</p>
          <div className="carousel-controls">
            <button type="button" className="carousel-arrow" onClick={() => move(-1)} aria-label="Xem khoảnh khắc trước"><ChevronLeft size={21} /></button>
            <div className="carousel-dots" aria-label="Chọn khoảnh khắc">
              {moments.map((moment, index) => (
                <button key={moment.title} type="button" className={`carousel-dot${index === activeIndex ? " is-active" : ""}`} onClick={() => setActiveIndex(index)} aria-label={`Đi đến khoảnh khắc ${index + 1}`} aria-current={index === activeIndex ? "true" : undefined} />
              ))}
            </div>
            <button type="button" className="carousel-arrow" onClick={() => move(1)} aria-label="Xem khoảnh khắc tiếp theo"><ChevronRight size={21} /></button>
            <span className="carousel-count">0{activeIndex + 1} <span>/ 0{moments.length}</span></span>
          </div>
        </div>
        <div className="moment-carousel" role="region" aria-roledescription="carousel" aria-label="Khoảnh khắc tại DayCare">
          <div className="moment-slide" key={activeMoment.title}>
            <img src={activeMoment.image} alt={activeMoment.alt} loading="lazy" />
            <div className="moment-overlay">
              <span className="moment-label">Khoảnh khắc {String(activeIndex + 1).padStart(2, "0")}</span>
              <h3>{activeMoment.title}</h3>
              <p>{activeMoment.text}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
