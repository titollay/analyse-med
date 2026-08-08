import { motion } from "framer-motion";
import heroimg from "../assets/illu-1.png";



export default function About() {
  return (
    <section id="about-us" style={{ background: "var(--bg-alt)" }}>
      <style>{`
        .about-root {
          font-family: 'DM Sans', sans-serif;
          max-width: 1200px;
          margin: 0 auto;
          padding: 100px 40px;
        }

        /* ── Section label ── */
        .about-label {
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
        .about-label::before {
          content: '';
          display: inline-block;
          width: 36px; height: 1.5px;
          background: #0284C7;
          margin-right: 12px;
          flex-shrink: 0;
        }

        /* ── Horizontal rule under heading ── */
        .about-rule {
          border: none;
          border-top: 1px solid var(--color-body, #e5e7eb);
          opacity: 0.2;
          margin: 0 0 60px;
        }

        /* ── Grid layout ── */
        .about-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 64px;
          align-items: center;
        }
        @media (max-width: 900px) {
          .about-grid { grid-template-columns: 1fr; gap: 40px; }
          .about-root { padding: 70px 24px; }
        }

        /* ── Left – image ── */
        .about-img-wrap {
          position: relative;
          display: flex;
          justify-content: center;
          align-items: center;
        }
        .about-img-blob {
          position: absolute;
          width: 90%; height: 90%;
          background: linear-gradient(135deg, rgba(2,132,199,0.1), rgba(56,189,248,0.08));
          border-radius: 60% 40% 55% 45% / 50% 55% 45% 50%;
          filter: blur(32px);
          z-index: 0;
        }
        .about-img {
          position: relative;
          z-index: 1;
          width: 88%;
          max-width: 420px;
          height: auto;
          object-fit: contain;
          filter: drop-shadow(0 24px 48px rgba(2,132,199,0.18));
        }

        /* glowing accent ring */
        .about-img-ring {
          position: absolute;
          z-index: 0;
          width: 200px; height: 200px;
          border-radius: 50%;
          border: 1.5px dashed rgba(2,132,199,0.25);
          top: 10%; left: 5%;
          animation: spin-ring 20s linear infinite;
        }
        @keyframes spin-ring { to { transform: rotate(360deg); } }

        /* ── Right – content ── */
        .about-content { display: flex; flex-direction: column; gap: 28px; }

        .about-philosophy-title {
          font-family: 'Cormorant Garamond', 'Georgia', serif;
          font-size: 2rem;
          font-weight: 700;
          color: var(--color-heading, #1e293b);
          margin: 0 0 6px;
        }

        .about-quote {
          font-family: 'Cormorant Garamond', 'Georgia', serif;
          font-size: 1.45rem;
          font-style: italic;
          font-weight: 600;
          color: var(--color-heading, #1e293b);
          line-height: 1.5;
          border-left: 3px solid #0284C7;
          padding-left: 20px;
          margin: 0;
        }

        .about-quote-mark {
          color: #0284C7;
          font-size: 2.5rem;
          line-height: 0;
          vertical-align: -0.5rem;
          font-style: normal;
        }

        .about-desc {
          font-size: 0.95rem;
          line-height: 1.75;
          color: var(--color-body, #64748b);
          margin: 0;
        }

        /* ── Feature pills ── */
        .about-features {
          display: flex;
          flex-direction: column;
          gap: 16px;
          margin-top: 8px;
        }

        .about-feature-item {
          display: flex;
          align-items: flex-start;
          gap: 14px;
          padding: 16px 18px;
          background: var(--bg-main, #f8fafc);
          border: 1px solid rgba(2,132,199,0.1);
          border-radius: 14px;
          transition: box-shadow 0.25s, transform 0.25s;
        }
        .about-feature-item:hover {
          box-shadow: 0 6px 24px rgba(2,132,199,0.1);
          transform: translateY(-2px);
        }
        .about-feature-icon {
          flex-shrink: 0;
          width: 42px; height: 42px;
          border-radius: 10px;
          background: linear-gradient(135deg, #e0f2fe, #bae6fd);
          display: flex; align-items: center; justify-content: center;
          color: #0284C7;
        }
        .about-feature-text h4 {
          margin: 0 0 3px;
          font-size: 0.92rem;
          font-weight: 700;
          color: var(--color-heading, #1e293b);
        }
        .about-feature-text p {
          margin: 0;
          font-size: 0.82rem;
          color: var(--color-body, #64748b);
          line-height: 1.55;
        }
      `}</style>

      <div className="about-root">
        {/* ── Header ── */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          viewport={{ once: true }}
        >
          <span className="about-label">About</span>
        </motion.div>
        <hr className="about-rule" />

        {/* ── Content grid ── */}
        <div className="about-grid">

          {/* Left – image */}
          <motion.div
            className="about-img-wrap"
            initial={{ opacity: 0, x: -40 }}
            whileInView={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
            viewport={{ once: true }}
          >
            <div className="about-img-blob" />
            <div className="about-img-ring" />
            <img src={heroimg} alt="AnalyseMed" className="about-img" />
          </motion.div>

          {/* Right – text */}
          <motion.div
            className="about-content"
            initial={{ opacity: 0, x: 40 }}
            whileInView={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1], delay: 0.1 }}
            viewport={{ once: true }}
          >
            <div>
              <h2 className="about-philosophy-title">Philosophy</h2>
            </div>

            <blockquote className="about-quote">
              <span className="about-quote-mark">«</span>
              &nbsp;MedDora met le pouvoir de l'information médicamenteuse directement entre vos mains.
              <span className="about-quote-mark">&nbsp;»</span>
            </blockquote>

            <p className="about-desc">
              Trouver le bon médicament au bon prix ne devrait pas être compliqué. MedDora vous aide à rechercher des médicaments, comparer les prix, trouver des alternatives moins chères, et accéder à des informations fiables sur les substances actives — en quelques secondes.
            </p>

            {/* Feature items */}
            
          </motion.div>

        </div>
      </div>
    </section>
  );
}
