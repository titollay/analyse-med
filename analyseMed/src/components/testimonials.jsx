import { Swiper, SwiperSlide } from "swiper/react";
import "swiper/css";
import "swiper/css/navigation";
import "swiper/css/pagination";
import "swiper/css/effect-fade";
import { Navigation, Pagination, Autoplay, EffectFade } from "swiper/modules";

import img1 from "../assets/team/1.webp";
import img12 from "../assets/team/12.webp";
import img19 from "../assets/team/19.webp";

// ─── Data ───────────────────────────────────────────────────────────────────

const testimonials = [
  {
    img: img1,
    name: "Sarah M.",
    role: "Utilisatrice Vérifiée",
    date: "Janvier 2026",
    stars: 5,
    text: "Incroyable ! J'ai trouvé des alternatives moins chères pour mes médicaments habituels. Économie de 40% sur mon traitement mensuel.",
  },
  {
    img: img12,
    name: "Karim A.",
    role: "Utilisateur Régulier",
    date: "Février 2026",
    stars: 5,
    text: "Excellente plateforme pour comparer les prix. Les informations sur les substances actives sont très claires et fiables.",
  },
  {
    img: img19,
    name: "Leila T.",
    role: "Patient",
    date: "Mars 2026",
    stars: 4,
    text: "Très satisfait de la recherche par substance active. J'ai pu trouver tous les génériques disponibles pour mon médicament.",
  },
  {
    img: img1,
    name: "Youssef B.",
    role: "Utilisateur Vérifié",
    date: "Mars 2026",
    stars: 5,
    text: "Mon outil de référence pour les médicaments. Les précautions d'emploi sont bien expliquées et faciles à comprendre.",
  },
  {
    img: img12,
    name: "Amal R.",
    role: "Professionnel de Santé",
    date: "Avril 2026",
    stars: 5,
    text: "Informations précises et à jour sur les médicaments marocains. Très utile pour conseiller les patients sur les alternatives.",
  },
  {
    img: img19,
    name: "Omar K.",
    role: "Utilisateur",
    date: "Avril 2026",
    stars: 4,
    text: "Recherche rapide et efficace. J'adore la fonction de comparaison des prix pour trouver le meilleur rapport qualité-prix.",
  },
];

// ─── Sub-components ──────────────────────────────────────────────────────────

function StarRating({ stars }) {
  return (
    <div className="flex gap-0.5 text-[#3498db] text-lg">
      {Array.from({ length: 5 }).map((_, i) => (
        <span key={i}>{i < stars ? "★" : "☆"}</span>
      ))}
    </div>
  );
}

function TestimonialCard({ t }) {
  return (
    <div className="bg-[var(--bg-main)] rounded-2xl p-6 border border-gray-100/10 shadow-sm flex flex-col gap-4 h-full hover:shadow-md hover:-translate-y-1 transition-all duration-300">
      {/* Quote icon */}
      <span className="text-[#3498db] text-5xl leading-none font-serif">"</span>

      {/* Stars */}
      <StarRating stars={t.stars} />

      {/* Text */}
      <p className="text-[var(--color-body)] text-sm lg:text-base leading-relaxed flex-1">
        {t.text}
      </p>

      {/* Divider */}
      <div className="border-t border-gray-100/10" />

      {/* Author */}
      <div className="flex items-center gap-3">
        <img
          src={t.img}
          alt={t.name}
          className="w-12 h-12 rounded-full object-cover border-2 border-[#3498db]"
        />
        <div>
          <p className="font-bold text-[var(--color-heading)] text-sm">{t.name}</p>
          <p className="text-[#3498db] text-xs">{t.role}</p>
        </div>
        <span className="ml-auto text-[var(--color-body)]/60 text-xs">{t.date}</span>
      </div>
    </div>
  );
}

// ─── Main Component ──────────────────────────────────────────────────────────

export default function Testimonials() {
  return (
    <div id="testimonial" className="relative">
      <style>{`
        /* Swiper pagination bullet customization */
        #testimonial .swiper-pagination-bullet {
          background: var(--color-body);
          opacity: 0.3;
        }
        #testimonial .swiper-pagination-bullet-active {
          background: #3498db;
          opacity: 1;
        }
      `}</style>
      <section className="relative bg-[var(--bg-alt)] text-[var(--color-heading)] overflow-hidden">
        {/* Main Content */}
        <div className="relative z-10 px-6 py-16 sm:py-24">
          <div className="max-w-7xl mx-auto px-4 lg:px-16 xl:px-8">
            {/* Header */}
            <div className="text-left mb-14">
              <p className="text-xs uppercase tracking-[0.3em] text-[#3498db] mb-4">
                <span className="divider-line" />
                Témoignages
              </p>
              <h2 className="display text-3xl lg:text-5xl font-bold mb-4 text-[var(--color-heading)]">
                Ce Que Disent Nos Utilisateurs
              </h2>
              <p className="text-[var(--color-body)] max-w-xl leading-relaxed">
                Découvrez pourquoi des milliers de patients et professionnels de santé font confiance à MedDora
                pour trouver des médicaments, comparer les prix et accéder à des informations fiables.
              </p>
            </div>

            {/* ── FEATURED SLIDER ── */}
            <div className="mb-14">
              <Swiper
                modules={[Navigation, Pagination, Autoplay, EffectFade]}
                spaceBetween={30}
                slidesPerView={1}
                autoplay={{ delay: 5000, disableOnInteraction: false, pauseOnMouseEnter: true }}
                effect="fade"
                fadeEffect={{ crossFade: true }}
                navigation={false}
                pagination={{ clickable: true }}
                loop={true}
              >
                {testimonials.slice(0, 3).map((t, i) => (
                  <SwiperSlide key={i}>
                    <div className="flex flex-col lg:flex-row items-center gap-10 pb-12 px-2 lg:px-16">
                      {/* Avatar */}
                      <div className="shrink-0">
                        <div className="relative">
                          <img
                            src={t.img}
                            alt={t.name}
                            className="w-[180px] h-[180px] rounded-2xl object-cover border-4 border-blue-400 shadow-xl"
                          />
                          <div className="absolute bg-blue-500 text-white -bottom-3 -right-3 rounded-full px-3 py-1 text-xs font-bold shadow">
                            {t.role}
                          </div>
                        </div>
                      </div>

                      {/* Text */}
                      <div className="text-center lg:text-left">
                        <span className="text-[#3498db] text-7xl leading-none font-serif">
                          "
                        </span>
                        <StarRating stars={t.stars} />
                        <h3 className="text-xl lg:text-2xl font-semibold my-3 leading-relaxed text-[var(--color-heading)]">
                          {t.text}
                        </h3>
                        <div className="flex items-center justify-center lg:justify-start gap-3">
                          <p className="font-bold text-[var(--color-heading)]">{t.name}</p>
                          <span className="text-[var(--color-body)]/50">•</span>
                          <p className="text-[var(--color-body)] text-sm">{t.date}</p>
                        </div>
                      </div>
                    </div>
                  </SwiperSlide>
                ))}
              </Swiper>
            </div>

            {/* ── GRID ── */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {testimonials.slice(3).map((t, i) => (
                <div key={i}>
                  <TestimonialCard t={t} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
