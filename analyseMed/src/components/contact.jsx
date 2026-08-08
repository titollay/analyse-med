import { useState, useRef } from "react";
import { motion, useInView } from "framer-motion";
import img1 from "../assets/contact-1.jpg";

const contactInfo = [
  {
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        className="w-5 h-5"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z"
        />
      </svg>
    ),
    label: "Téléphone",
    value: "0676892376",
    href: "tel:0676892376",
  },
  {
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        className="w-5 h-5"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75"
        />
      </svg>
    ),
    label: "Email",
    value: "tahaallay123@gmail.com",
    href: "mailto:tahaallay123@gmail.com",
  },
  {
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
        <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
      </svg>
    ),
    label: "LinkedIn",
    value: "Taha Allay",
    href: "https://www.linkedin.com/in/taha-allay-baa0a72a9/",
  },
  {
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        className="w-5 h-5"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z"
        />
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z"
        />
      </svg>
    ),
    label: "Localisation",
    value: "oujda 123 Andalos",
    href: "#",
  },
];

const socials = [
  {
    label: "FB",
    href: "#!",
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
        <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
      </svg>
    ),
  },
  {
    label: "X",
    href: "#!",
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
    ),
  },
  {
    label: "LI",
    href: "https://www.linkedin.com/in/taha-allay-baa0a72a9/",
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
        <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
      </svg>
    ),
  },
];

export default function Contact() {
  const [formState, setFormState] = useState({
    name: "",
    email: "",
    message: "",
  });
  const [submitted, setSubmitted] = useState(false);
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: "-100px" });

  const handleSubmit = (e) => {
    e.preventDefault();
    setSubmitted(true);
    setTimeout(() => setSubmitted(false), 3000);
  };

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;0,600;1,300;1,400&family=DM+Sans:wght@300;400;500&display=swap');

        .contact-root {
          font-family: 'DM Sans', sans-serif;
          background: var(--bg-alt);
          color: var(--color-heading);
          position: relative;
          overflow: hidden;
        }

        .contact-display {
          font-family: 'Cormorant Garamond', serif;
        }

        .noise-bg::before {
          content: '';
          position: absolute;
          inset: 0;
          background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)' opacity='0.04'/%3E%3C/svg%3E");
          pointer-events: none;
          z-index: 0;
        }

        .glow-orb {
          position: absolute;
          border-radius: 50%;
          filter: blur(120px);
          pointer-events: none;
        }

        .line-input {
          background: transparent;
          border: none;
          border-bottom: 1px solid var(--color-body);
          opacity: 0.6;
          outline: none;
          width: 100%;
          padding: 12px 0;
          color: var(--color-heading);
          font-family: 'DM Sans', sans-serif;
          font-size: 0.9rem;
          transition: border-color 0.3s ease;
        }

        .line-input::placeholder { color: var(--color-body); opacity: 0.5; }
        .line-input:focus { border-bottom-color: #3498db; }

        .line-textarea {
          background: transparent;
          border: none;
          border-bottom: 1px solid var(--color-body);
          opacity: 0.6;
          outline: none;
          width: 100%;
          padding: 12px 0;
          color: var(--color-heading);
          font-family: 'DM Sans', sans-serif;
          font-size: 0.9rem;
          resize: none;
          transition: border-color 0.3s ease;
        }

        .line-textarea::placeholder { color: var(--color-body); opacity: 0.5; }
        .line-textarea:focus { border-bottom-color: #3498db; }

        .submit-btn {
          position: relative;
          overflow: hidden;
          background: transparent;
          border: 1px solid rgba(37,99,235,0.6);
          color: #3498db;
          padding: 14px 40px;
          font-family: 'DM Sans', sans-serif;
          font-size: 0.8rem;
          letter-spacing: 0.15em;
          text-transform: uppercase;
          cursor: pointer;
          transition: color 0.4s ease;
        }

        .submit-btn::before {
          content: '';
          position: absolute;
          inset: 0;
          background: #3498db;
          transform: translateX(-101%);
          transition: transform 0.4s cubic-bezier(0.22, 1, 0.36, 1);
        }

        .submit-btn:hover::before { transform: translateX(0); }
        .submit-btn:hover { color: #ffffff; }
        .submit-btn span { position: relative; z-index: 1; }

        .contact-info-item {
          position: relative;
          padding: 20px 0;
          border-bottom: 1px solid rgba(var(--color-body-rgb, 119, 119, 119), 0.2);
          display: flex;
          align-items: center;
          gap: 16px;
          text-decoration: none;
          color: inherit;
          transition: all 0.3s ease;
        }

        .contact-info-item:hover { opacity: 1; border-bottom-color: #3498db; }
        .contact-info-item:hover .info-icon { background: #3498db; color: #ffffff; opacity: 1; border-color: #3498db; }
        .contact-info-item:hover .info-value { color: #3498db; }

        .info-icon {
          width: 40px;
          height: 40px;
          border: 1px solid rgba(var(--color-body-rgb, 119, 119, 119), 0.3);
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          transition: all 0.3s ease;
          color: #3498db;
        }

        .info-value {
          font-size: 0.88rem;
          transition: color 0.3s ease;
          color: var(--color-heading);
        }

        .info-label {
          font-size: 0.7rem;
          letter-spacing: 0.1em;
          text-transform: uppercase;
          color: var(--color-body);
          margin-bottom: 2px;
        }

        .social-btn {
          width: 38px;
          height: 38px;
          border: 1px solid var(--color-body);
          display: flex;
          align-items: center;
          justify-content: center;
          color: var(--color-body);
          opacity: 0.6;
          text-decoration: none;
          transition: all 0.3s ease;
          font-size: 0.7rem;
          font-weight: 500;
          letter-spacing: 0.05em;
        }

        .social-btn:hover { border-color: #3498db; color: #3498db; background: rgba(52,152,219,0.05); }

        .map-wrapper {
          position: relative;
        }

        .map-wrapper::after {
          content: '';
          position: absolute;
          inset: 0;
          border: 1px solid rgba(52,152,219,0.4);
          pointer-events: none;
          z-index: 2;
        }

        .divider-line {
          width: 40px;
          height: 1px;
          background: #3498db;
          display: inline-block;
          vertical-align: middle;
          margin-right: 12px;
        }
      `}</style>

      <section
        id="contact"
        className="contact-root noise-bg relative py-10 lg:py-16"
      >
        {/* Ambient glows */}
        <div className="glow-orb w-96 h-96 bg-blue-400/10 top-0 right-0" />
        <div className="glow-orb w-64 h-64 bg-blue-400/5 bottom-32 left-20" />

        <div className="relative z-10 max-w-7xl mx-auto px-6 lg:px-16">
          {/* ── HEADER ── */}
          <motion.div
            ref={ref}
            className="mb-20 relative"
            initial={{ opacity: 0, y: 50 }}
            animate={inView ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="relative">
              <p className="text-xs uppercase tracking-[0.3em] text-[#3498db] mb-4">
                <span className="divider-line" />
                Contactez-Nous
              </p>
              <h2 className="contact-display text-5xl lg:text-7xl font-light leading-[1.05] mb-4 text-[var(--color-heading)]">
                Démarrons une<br />
                <em className="text-blue-400">conversation</em>
              </h2>
              <p className="text-sm text-[var(--color-body)] max-w-sm leading-relaxed mt-6">
                Des questions sur la recherche de médicaments, les prix ou les alternatives ?
                Contactez-nous. Nous sommes toujours disponibles pour vous aider à trouver les informations dont vous avez besoin.
              </p>
            </div>
          </motion.div>

          {/* ── TOP GRID: Map + Contact Info ── */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 mb-20">
            {/* Map */}
            <motion.div
              className="map-wrapper h-[360px] overflow-hidden"
              initial={{ opacity: 0, x: -40 }}
              animate={inView ? { opacity: 1, x: 0 } : {}}
              transition={{
                duration: 0.8,
                delay: 0.2,
                ease: [0.22, 1, 0.36, 1],
              }}
            >
              <iframe
                src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d1983.8899982912885!2d-2.023889!3d34.686111!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0xd7864a7c0000000%3A0x0!2sOujda%2C%20Morocco!5e0!3m2!1sen!2sma!4v1693123456789"
                width="100%"
                height="100%"
                style={{
                  filter: "grayscale(1) contrast(0.9) brightness(0.95)",
                }}
                className="border-0"
                allowFullScreen
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </motion.div>

            {/* Contact Info */}
            <motion.div
              initial={{ opacity: 0, x: 40 }}
              animate={inView ? { opacity: 1, x: 0 } : {}}
              transition={{
                duration: 0.8,
                delay: 0.3,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="flex flex-col justify-between"
            >
              <div>
                <h3 className="contact-display text-2xl font-light mb-6 text-[var(--color-heading)]">
                  Restez Connecté
                </h3>
                <p className="text-sm text-[var(--color-body)] mb-8 leading-relaxed">
                  Restez en contact avec notre équipe ; nous sommes disponibles pour répondre à vos besoins à tout moment.
                </p>

                <div>
                  {contactInfo.map((item, i) => (
                    <a
                      key={i}
                      href={item.href}
                      className="contact-info-item"
                      target={item.href.startsWith("http") ? "_blank" : undefined}
                      rel={item.href.startsWith("http") ? "noopener noreferrer" : undefined}
                    >
                      <div className="info-icon">{item.icon}</div>
                      <div>
                        <div className="info-label">{item.label}</div>
                        <div className="info-value">{item.value}</div>
                      </div>
                    </a>
                  ))}
                </div>
              </div>

              {/* Socials */}
              <div className="flex gap-3 mt-8">
                {socials.map((s, i) => (
                  <a
                    key={i}
                    href={s.href}
                    className="social-btn"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {s.icon}
                  </a>
                ))}
              </div>
            </motion.div>
          </div>

          {/* ── BOTTOM: Form + Image ── */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            {/* Form */}
            <motion.div
              className="lg:col-span-7"
              initial={{ opacity: 0, y: 40 }}
              animate={inView ? { opacity: 1, y: 0 } : {}}
              transition={{
                duration: 0.8,
                delay: 0.4,
                ease: [0.22, 1, 0.36, 1],
              }}
            >
              <div className="border-t border-[var(--color-body)]/10 pt-10">
                <p className="text-xs uppercase tracking-[0.3em] text-[#3498db] mb-2">
                  <span className="divider-line" />
                  Envoyez-nous un Message
                </p>
                <h3 className="contact-display text-3xl lg:text-4xl font-light mb-8 text-[var(--color-heading)]">
                  Contactez-nous
                </h3>

                {submitted ? (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="border border-blue-400/30 bg-blue-500/5 p-8 text-center"
                  >
                    <p className="contact-display text-2xl font-light text-[#3498db] mb-2">
                      Merci
                    </p>
                    <p className="text-sm text-[var(--color-body)]/60">
                      Votre message a été envoyé. Nous vous répondrons bientôt.
                    </p>
                  </motion.div>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-8">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                      <div>
                        <label className="block text-xs uppercase tracking-[0.15em] text-[var(--color-body)] mb-3">
                          Nom Complet
                        </label>
                        <input
                          type="text"
                          placeholder="Votre Nom"
                          required
                          className="line-input"
                          value={formState.name}
                          onChange={(e) =>
                            setFormState({ ...formState, name: e.target.value })
                          }
                        />
                      </div>
                      <div>
                        <label className="block text-xs uppercase tracking-[0.15em] text-[var(--color-body)] mb-3">
                          Adresse Email
                        </label>
                        <input
                          type="email"
                          placeholder="votre.email@example.com"
                          required
                          className="line-input"
                          value={formState.email}
                          onChange={(e) =>
                            setFormState({
                              ...formState,
                              email: e.target.value,
                            })
                          }
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs uppercase tracking-[0.15em] text-[var(--color-body)] mb-3">
                        Message
                      </label>
                      <textarea
                        rows="5"
                        placeholder="Dites-nous comment nous pouvons aider..."
                        required
                        className="line-textarea"
                        value={formState.message}
                        onChange={(e) =>
                          setFormState({
                            ...formState,
                            message: e.target.value,
                          })
                        }
                      />
                    </div>

                    <button
                      type="submit"
                      className="submit-btn"
                    >
                      <span>Envoyer le Message →</span>
                    </button>
                  </form>
                )}
              </div>
            </motion.div>

            {/* Image */}
            <motion.div
              className="lg:col-span-5"
              initial={{ opacity: 0, y: 40 }}
              animate={inView ? { opacity: 1, y: 0 } : {}}
              transition={{
                duration: 0.8,
                delay: 0.55,
                ease: [0.22, 1, 0.36, 1],
              }}
            >
              <div className="relative">
                {/* Decorative frame */}
                <div className="absolute -top-3 -left-3 w-24 h-24 border-t border-l border-blue-500/30 pointer-events-none z-10" />
                <div className="absolute -bottom-3 -right-3 w-24 h-24 border-b border-r border-blue-500/30 pointer-events-none z-10" />
                <img
                  src={img1}
                  alt="Contact"
                  className="w-full h-80 lg:h-[440px] object-cover rounded-lg"
                  style={{ filter: "grayscale(0%) brightness(1)" }}
                />
                {/* Caption overlay */}
                <div className="absolute bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-black/80 to-transparent rounded-b-lg">
                  <p className="text-xs text-[#e8e0d5]/40 mt-1 uppercase tracking-widest">
                    MedDora
                  </p>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>
    </>
  );
}
