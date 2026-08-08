import img1 from "../assets/hero-1.png";
import img2 from "../assets/hero-11.png";
import img3 from "../assets/hero-2.png";
import img4 from "../assets/illu-1.png";

export default function ShowcaseMarquee() {
  const uniqueImages = [img1, img2, img3, img4];
  
  // Duplicate images to create a seamless infinite scroll loop
  const marqueeImages = [...uniqueImages, ...uniqueImages, ...uniqueImages];

  return (
    <section className="marquee-section">
      <style>{`
        .marquee-section {
          width: 100%;
          background: #F4F7FA; /* premium deep dark background */
          padding: 80px 0;
          overflow: hidden;
          position: relative;
          z-index: 15;
          border-top: 1px solid rgba(255, 255, 255, 0.05);
          border-bottom: 1px solid rgba(255, 255, 255, 0.05);
        }

        .marquee-wrapper {
          display: flex;
          width: max-content;
          animation: marquee-anim 35s linear infinite;
        }

        .marquee-wrapper:hover {
          animation-play-state: paused;
        }

        .marquee-item {
          width: 50vw;
          max-width: 600px;
          flex-shrink: 0;
          padding: 0 16px;
        }

        @media (min-width: 768px) {
          .marquee-item {
            width: 32vw;
          }
        }

        .marquee-card {
          width: 100%;
          position: relative;
          padding-top: 60%; /* 5:3 Aspect Ratio */
          overflow: hidden;
          border-radius: 12px;
          border: 1px solid rgba(255, 255, 255, 0.08);
          box-shadow: 0 10px 25px rgba(0, 0, 0, 0.35);
          background: #111;
          cursor: pointer;
        }

        .marquee-img {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          object-fit: cover;
          transition: transform 0.8s cubic-bezier(0.25, 1, 0.5, 1);
        }

        .marquee-card:hover .marquee-img {
          transform: scale(1.06);
        }

        .marquee-overlay {
          position: absolute;
          inset: 0;
          background: rgba(0, 0, 0, 0.25);
          transition: background 0.4s ease;
        }

        .marquee-card:hover .marquee-overlay {
          background: rgba(0, 0, 0, 0);
        }

        @keyframes marquee-anim {
          0% {
            transform: translate3d(0, 0, 0);
          }
          100% {
            transform: translate3d(-33.33%, 0, 0); /* matches the duplicated set width */
          }
        }
      `}</style>
      <div className="marquee-wrapper">
        {marqueeImages.map((imgSrc, idx) => (
          <div key={idx} className="marquee-item">
            <div className="marquee-card">
              <img
                src={imgSrc}
                alt={`Portfolio Marquee ${idx}`}
                className="marquee-img"
                loading="lazy"
                decoding="async"
              />
              <div className="marquee-overlay" />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
