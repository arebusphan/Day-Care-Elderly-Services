import AboutSection from "./AuboutSection";
import BlogSection from "./BlogSection";
import HeroSection from "./HeroSection";
import HoursSection from "./HoursSection";
import PackagesSection from "./PackagesSection";
import ServiceSection from "./ServiceSection";

export default function Home() {
  return (
    <div className="home-page">
      <HeroSection />
      <AboutSection />
      <ServiceSection />
      <HoursSection />
      <PackagesSection />
      <BlogSection />
    </div>
  );
}
