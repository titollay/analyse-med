import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import deptPhoto from "../assets/hero-11.png";

// ─── Department Data ──────────────────────────────────────────────────────────

const departments = [
  {
    id: "search",
    iconSvg: (
      <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" width="44" height="44">
        <path d="M32 10C32 10 18 28 18 38C18 45.732 24.268 52 32 52C39.732 52 46 45.732 46 38C46 28 32 10 32 10Z" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M26 38C26 34.686 28.686 32 32 32" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    ),
    label: "Recherche de Médicaments",
    title: "Recherche par Nom ou Substance Active",
    desc: "Trouvez instantanément n'importe quel médicament par son nom commercial ou sa substance active. Recherche intelligente avec autocomplete pour des résultats rapides et précis.",
  },
  {
    id: "alternatives",
    iconSvg: (
      <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" width="44" height="44">
        <rect x="14" y="24" width="36" height="16" rx="8" transform="rotate(-45 32 32)" stroke="currentColor" strokeWidth="2.5" />
        <line x1="23.5" y1="40.5" x2="40.5" y2="23.5" stroke="currentColor" strokeWidth="2.5" />
        <circle cx="47" cy="47" r="7" stroke="currentColor" strokeWidth="2.5" fill="currentColor" fillOpacity="0.15" />
        <path d="M47 44v6M44 47h6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    ),
    label: "Alternatives & Génériques",
    title: "Trouvez des Alternatives Moins Chères",
    desc: "Comparez les prix et découvrez les alternatives génériques disponibles. Classement par prix du moins cher au plus cher pour économiser sur vos traitements.",
  },
  {
    id: "details",
    iconSvg: (
      <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" width="44" height="44">
        <rect x="14" y="10" width="36" height="44" rx="4" stroke="currentColor" strokeWidth="2.5" />
        <path d="M22 22h20M22 30h20M22 38h12" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M42 14v8M38 18h8" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    ),
    label: "Informations Détaillées",
    title: "Fiches Complètes sur les Médicaments",
    desc: "Accédez à des informations détaillées : dosage, forme pharmaceutique, fabricant, nécessité d'ordonnance, indications, et date de dernière mise à jour.",
  },
  {
    id: "precautions",
    iconSvg: (
      <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" width="44" height="44">
        <path d="M32 8L14 16v16c0 12 8 20 18 24 10-4 18-12 18-24V16L32 8z" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M24 32l5 5 11-11" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    label: "Précautions d'Emploi",
    title: "Avant d'utiliser ce médicament",
    desc: "Informations essentielles : nécessité d'ordonnance, contre-indications importantes, grossesse, enfants, prise avec aliment, et conditions de conservation.",
  },
  {
    id: "substance",
    iconSvg: (
      <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" width="44" height="44">
        <path d="M32 12c-11 0-18 7-18 14 0 4 2 8 6 11v7l6-3c2 .6 4 1 6 1 11 0 18-7 18-14s-7-15-18-16z" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M24 32l4-8 4 8 4-12" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    label: "Par Substance Active",
    title: "Tous les Médicaments par Substance",
    desc: "Découvrez tous les médicaments contenant une même substance active. Utile pour comparer les options disponibles et trouver l'alternative qui vous convient.",
  },
  {
    id: "ocr",
    iconSvg: (
      <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" width="44" height="44">
        <path d="M10 20h20M20 12v8" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M12 20c2 6 7 11 14 14" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M28 20c-1.5 4-5 9-12 14" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M34 50l10-22 10 22M37 44h14" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    label: "Lecture d'Ordonnances",
    title: "OCR & Analyse d'Ordonnances",
    desc: "Bientôt : téléchargez une photo de votre ordonnance pour une lecture automatique et des explications sur les médicaments prescrits.",
  },
];

// ─── Component ────────────────────────────────────────────────────────────────

export default function Services() {
  const [activeTab, setActiveTab] = useState(departments[0].id);
  const active = departments.find((d) => d.id === activeTab);

  return (
    <section id="services" style={{ background: "var(--bg-main)", padding: "80px 0 0" }}>
      <style>{`
        /* ── Section Label (matches About / page-wide pattern) ── */
        .dept-label {
          font-size: 0.7rem;
          letter-spacing: 0.32em;
          text-transform: uppercase;
          color: #0284C7;
          font-weight: 600;
          display: flex;
          align-items: center;
          gap: 0;
          margin-bottom: 12px;
        }
        .dept-label::before {
          content: '';
          display: inline-block;
          width: 36px; height: 1.5px;
          background: #0284C7;
          margin-right: 12px;
          flex-shrink: 0;
        }
        .dept-rule {
          border: none;
          border-top: 1px solid var(--color-body, #e5e7eb);
          opacity: 0.2;
          margin: 0 0 48px;
        }
        .dept-heading {
          font-family: 'Cormorant Garamond', Georgia, serif;
          font-size: clamp(1.8rem, 4vw, 2.6rem);
          font-weight: 700;
          color: var(--color-heading, #1e293b);
          margin: 0 0 4px;
          line-height: 1.2;
        }
        .dept-header-root {
          font-family: 'DM Sans', sans-serif;
          max-width: 1200px;
          margin: 0 auto;
          padding: 0 40px;
        }
        @media (max-width: 768px) {
          .dept-header-root { padding: 0 20px; }
        }

        /* ── Tab Grid ── */
        .dept-tab-grid {
          display: grid;
          grid-template-columns: repeat(6, 1fr);
          max-width: 1200px;
          margin: 0 auto 0;
          padding: 0 40px;
          gap: 0;
          border-bottom: none;
        }

        @media (max-width: 900px) {
          .dept-tab-grid { grid-template-columns: repeat(3, 1fr); padding: 0 20px; }
        }
        @media (max-width: 560px) {
          .dept-tab-grid { grid-template-columns: repeat(2, 1fr); }
        }

        .dept-tab-cell {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 12px;
          padding: 28px 16px 24px;
          background: #fff;
          border: 1px solid #e5eaf2;
          cursor: pointer;
          transition: background 0.25s, color 0.25s, border-color 0.25s;
          position: relative;
          outline: none;
        }

        /* Remove inner duplicate borders */
        .dept-tab-cell:not(:first-child) { border-left: none; }
        .dept-tab-cell:nth-child(n+4) { border-top: none; }

        .dept-tab-cell:hover {
          background: #f0f8ff;
        }

        .dept-tab-cell.tab-active {
          background: linear-gradient(135deg, #29bce8, #1a8fd1);
          border-color: #29bce8;
          z-index: 2;
        }

        .dept-tab-cell svg {
          color: #0284c7;
          transition: color 0.25s;
        }

        .dept-tab-cell.tab-active svg {
          color: #fff;
        }

        .dept-tab-cell span {
          font-size: 0.82rem;
          font-weight: 600;
          color: #334155;
          text-align: center;
          line-height: 1.3;
          transition: color 0.25s;
        }

        .dept-tab-cell.tab-active span {
          color: #fff;
        }

        /* ── Panel ── */
        .dept-panel-outer {
          max-width: 1200px;
          margin: 30px auto 100px;
          padding: 0 40px;
          overflow: hidden;
        }

        .dept-panel-inner {
          display: grid; 
          grid-template-columns: 1fr 1fr;
          min-height: 440px;
          border-radius: 16px;
          overflow: hidden;
          box-shadow: 0 20px 48px rgba(2, 132, 199, 0.08);
          border: 1px solid rgba(2,132,199,0.1);
        }

        @media (max-width: 768px) {
          .dept-panel-outer { padding: 0 20px; margin-bottom: 60px; }
          .dept-panel-inner { grid-template-columns: 1fr; border-radius: 12px; }
          .dept-panel-right { min-height: 280px; }
        }

        /* Left – Blue gradient */
        .dept-panel-left {
          background: linear-gradient(135deg, #29bce8 0%, #1a8fd1 60%, #1272b6 100%);
          padding: 56px 60px;
          display: flex;
          flex-direction: column;
          justify-content: center;
          gap: 24px;
        }

        @media (max-width: 900px) {
          .dept-panel-left { padding: 44px 36px; }
        }

        .dept-panel-left h3 {
          font-family: 'Cormorant Garamond', Georgia, serif;
          font-size: clamp(1.4rem, 2.5vw, 2rem);
          font-weight: 700;
          color: #fff;
          margin: 0;
          line-height: 1.35;
        }

        .dept-panel-left p {
          font-size: 0.95rem;
          color: rgba(255,255,255,0.88);
          line-height: 1.8;
          margin: 0;
          max-width: 440px;
        }

        .dept-panel-cta {
          display: inline-flex;
          align-items: center;
          gap: 10px;
          padding: 14px 32px;
          background: #fff;
          color: #1272b6;
          font-size: 0.9rem;
          font-weight: 700;
          border: none;
          border-radius: 4px;
          cursor: pointer;
          text-decoration: none;
          width: fit-content;
          transition: background 0.2s, transform 0.2s, box-shadow 0.2s;
          box-shadow: 0 4px 16px rgba(0,0,0,0.12);
        }

        .dept-panel-cta:hover {
          background: #e0f2fe;
          transform: translateY(-2px);
          box-shadow: 0 8px 24px rgba(0,0,0,0.16);
        }

        .dept-panel-cta svg {
          width: 16px; height: 16px;
          transition: transform 0.2s;
          flex-shrink: 0;
        }

        .dept-panel-cta:hover svg { transform: translateX(4px); }

        /* Right – Photo */
        .dept-panel-right {
          position: relative;
          overflow: hidden;
          min-height: 420px;
        }

        .dept-panel-right img {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          object-fit: cover;
          object-position: center;
        }
      `}</style>

      {/* ── Section Header (same pattern as About) ── */}
      <div className="dept-header-root">
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          viewport={{ once: true }}
        >
          <span className="dept-label">Nos Fonctionnalités</span>
          <h2 className="dept-heading">Nos Services Médicaux</h2>
        </motion.div>
        <hr className="dept-rule" />
      </div>

      {/* ── Tab Grid ── */}
      <motion.div
        className="dept-tab-grid"
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, delay: 0.1 }}
        viewport={{ once: true }}
      >
        {departments.map((dept) => (
          <button
            key={dept.id}
            className={`dept-tab-cell${activeTab === dept.id ? " tab-active" : ""}`}
            onClick={() => setActiveTab(dept.id)}
          >
            {dept.iconSvg}
            <span>{dept.label}</span>
          </button>
        ))}
      </motion.div>

      {/* ── Content Panel ── */}
      <div className="dept-panel-outer">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            className="dept-panel-inner"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            {/* Left – Blue gradient text */}
            <div className="dept-panel-left">
              <h3>{active.title}</h3>
              <p>{active.desc}</p>
              <a href="#drop-zone" className="dept-panel-cta">
                Essayer maintenant
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12h14M12 5l7 7-7 7" />
                </svg>
              </a>
            </div>

            {/* Right – Photo */}
            <div className="dept-panel-right">
              <img src={deptPhoto} alt={active.label} loading="lazy" />
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}
