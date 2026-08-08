
import "@fortawesome/fontawesome-free/css/all.min.css";
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { useTheme } from "../context/ThemeContext";
import logo from "../assets/logo.png";
import logo1 from "../assets/logo-1.png";

const navLinks = [
  { label: "Accueil", href: "/" },
  { label: "À Propos", href: "#about-us" },
  { label: "Services", href: "#services" },
  { label: "Témoignages", href: "#testimonial" },
  { label: "Contact", href: "#contact" },
];

export default function NavBar({ className = "" }) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const isAuthenticated = localStorage.getItem("token") || false;

  useEffect(() => setMounted(true), []);

  // const handleBuildCVClick = () => {
  //   if (typeof window !== "undefined") {
  //     localStorage.setItem("autoOpenModal", "true");
  //   }
  //   if (!isAuthenticated) {
  //     navigate("/login?callbackUrl=" + encodeURIComponent("/admin?create=true"));
  //   } else {
  //     navigate("/admin?create=true");
  //   }
  // };

  // Smart anchor/page navigation
  const handleAnchorClick = (e, link) => {
    const { href, page } = link;
    if (!href.startsWith("#")) return; // regular <Link> handled by router
    e.preventDefault();

    // If this link has a dedicated page (e.g. Categories → /items)
    // and we are NOT already on the home page, go to that page directly.
    if (page && pathname !== "/") {
      navigate(page);
      setMenuOpen(false);
      return;
    }

    // Otherwise: scroll to anchor on home page
    if (pathname === "/") {
      const el = document.querySelector(href);
      if (el) el.scrollIntoView({ behavior: "smooth" });
    } else {
      navigate("/");
      setTimeout(() => {
        const el = document.querySelector(href);
        if (el) el.scrollIntoView({ behavior: "smooth" });
      }, 400);
    }
    setMenuOpen(false);
  };

  useEffect(() => {
    const handleScroll = () => {
      const offset = window.scrollY || document.documentElement.scrollTop;
      setScrolled(offset > 15);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) setMenuOpen(false);
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const fab = [
    {
      label: isAuthenticated ? "logout" : "login",
      href: isAuthenticated ? "/logout" : "/login",
      icon: <i className={`fa-regular fa-circle-user ${scrolled ? "text-blue-500" : "text-white"}`}></i>,
      onClick: isAuthenticated ? () => {
        localStorage.removeItem("token");
        window.location.href = "/";
      } : undefined,
    },
  ];

  if (pathname === '/login') return null;

  return (
    <>
      <style>{`
        .nav-root {
          font-family: 'DM Sans', sans-serif;
        }

        .nav-link {
          position: relative;
          font-size: 0.8rem;
          letter-spacing: 0.12em;
          text-transform: uppercase;
          color: inherit;
          text-decoration: none;
          padding-bottom: 3px;
          transition: all 0.25s ease;
        }

        .nav-link::after {
          content: '';
          position: absolute;
          bottom: 0; left: 0;
          width: 0%; height: 1px;
          background: #3498db;
          transition: width 0.3s cubic-bezier(0.22,1,0.36,1);
        }

        .nav-link:hover { 
          color: var(--nav-hover-color, #ffffff);
          opacity: 1;
        }
        .nav-link:hover::after { 
          width: 100%; 
          background: var(--nav-hover-color, #ffffff);
        }

        .nav-btn {
          position: relative;
          overflow: hidden;
          padding: 8px 22px;
          border: 1px solid rgba(52,152,219,0.6);
          background: transparent;
          color: #3498db;
          font-family: 'DM Sans', sans-serif;
          font-size: 0.7rem;
          font-weight: 500;
          letter-spacing: 0.15em;
          text-transform: uppercase;
          text-decoration: none;
          transition: color 0.35s ease;
          white-space: nowrap;
          display: inline-block;
        }

        .nav-btn::before {
          content: '';
          position: absolute;
          inset: 0;
          background: #3498db;
          transform: translateX(-101%);
          transition: transform 0.35s cubic-bezier(0.22,1,0.36,1);
        }

        .nav-btn:hover::before { transform: translateX(0); }
        .nav-btn:hover { color: #fff; }
        .nav-btn span { position: relative; z-index: 1; }

        .ham-line {
          display: block;
          width: 22px;
          height: 1.5px;
          background: currentColor;
          transition: all 0.3s cubic-bezier(0.22,1,0.36,1);
          transform-origin: center;
        }

        .mob-link {
          font-family: 'DM Sans', sans-serif;
          font-size: 0.75rem;
          letter-spacing: 0.18em;
          text-transform: uppercase;
          color: #ffffff;
          text-decoration: none;
          padding: 14px 0;
          border-bottom: 1px solid rgba(255,255,255,0.15);
          opacity: 0.8;
          display: block;
          transition: all 0.25s ease;
        }

        .mob-link:hover { color: #ffffff; padding-left: 8px; opacity: 1; }

        .nav-social-btn {
          width: 40px;
          height: 40px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 12px;
          background: rgba(52, 152, 219, 0.05);
          border: 1px solid rgba(52, 152, 219, 0.15);
          color: inherit;
          transition: all 0.3s cubic-bezier(0.22, 1, 0.36, 1);
          position: relative;
        }
        .nav-social-btn:hover {
          background: rgba(255, 255, 255, 0.1);
          border-color: rgba(255, 255, 255, 0.4);
          color: inherit;
          transform: translateY(-2px);
        }
      `}</style>

      <header
        className={`
          nav-root fixed top-0 left-0 w-full z-50 
          transition-all duration-400 
          ${
            scrolled
              ? "bg-[var(--bg-alt)]/95 backdrop-blur-xl border-b border-gray-100 shadow-md text-[var(--color-heading)] [--nav-hover-color:#3498DB]"
              : "bg-[#0284C7] text-white [--nav-hover-color:#ffffff]"
          }
          ${className}
        `}
      >
        <div className="flex justify-around items-center px-6 sm:px-10 xl:px-14 py-2">
          {/* Logo */}
          <Link className="flex justify-center items-center gap-2" to="#">
            <img
              src={scrolled ? logo1 : logo}
              className="w-8 sm:w-16 xl:w-16 h-auto object-contain transition-opacity duration-300"
              alt="Ai Logo"
            />
            <h2 className="text-2xl font-bold tracking-tight">
              Med
              <span className={scrolled ? "text-[#3498db]" : "text-white opacity-80"}>
                Dora
              </span>
            </h2>
          </Link>

          <nav className="hidden lg:block">
            <ul className="flex flex-row items-center text-xs xl:text-sm 2xl:text-base md:text-xs gap-2 xl:gap-2 md:gap-4 sm:gap-3 text-shadow-2xs bold justify-around space-x-11">
              {navLinks.map((link) => (
                <li key={link.label}>
                  <a
                    href={link.href}
                    className="nav-link"
                    onClick={(e) => handleAnchorClick(e, link)}
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          {/* Desktop right */}
          <div className="hidden lg:block">
            <div className="flex items-center gap-4">
              {/* Dark Mode Toggle */}
              {mounted && (
                <button
                  onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                  className={`nav-social-btn ${scrolled ? "text-blue-500" : "text-white"}`}
                  aria-label="Toggle theme"
                >
                  {theme === "dark" ? (
                    <i className="fa-solid fa-sun text-white text-lg"></i>
                  ) : (
                    <i className={`fa-solid fa-moon text-sm transition-colors ${scrolled ? "text-blue-500" : "text-white"}`}></i>
                  )}
                </button>
              )}

              {fab.map((s, i) => (
                <a
                  key={i}
                  href={s.href}
                  onClick={s.onClick || undefined}
                  className="nav-social-btn"
                  aria-label={s.label}
                  style={{ cursor: "pointer" }}
                >
                  {s.icon}
                </a>
              ))}
              {pathname === "/" && (
                <div
                  // onClick={handleBuildCVClick}
                  className={`relative inline-block group px-5 py-2.5 overflow-hidden rounded-lg border cursor-pointer transition-all ${scrolled ? "border-blue-600" : "border-white/50 hover:border-white"}`}
                >
                  <span className={`absolute top-0 left-0 w-0 h-full transition-all duration-500 group-hover:w-full ${scrolled ? "bg-blue-600" : "bg-white"}`}></span>
                  <span className={`relative z-10 text-xs xl:text-sm font-semibold transition-colors ${scrolled ? "text-blue-500 group-hover:text-white" : "text-white group-hover:text-[#5B73D5]"}`}>
                    Start Analysis
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Hamburger */}
          <button
            className="lg:hidden flex flex-col justify-center items-center gap-[5px] w-9 h-9 relative z-50"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Toggle menu"
          >
            <span
              className="ham-line"
              style={{
                transform: menuOpen
                  ? "translateY(6.5px) rotate(45deg)"
                  : "none",
                background: menuOpen ? "#3498db" : undefined,
              }}
            />
            <span
              className="ham-line"
              style={{
                opacity: menuOpen ? 0 : 1,
                transform: menuOpen ? "scaleX(0)" : "none",
              }}
            />
            <span
              className="ham-line"
              style={{
                transform: menuOpen
                  ? "translateY(-6.5px) rotate(-45deg)"
                  : "none",
                background: menuOpen ? "#3498db" : undefined,
              }}
            />
          </button>
        </div>

        {/* Mobile Menu */}
        <AnimatePresence>
          {menuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="lg:hidden text-center overflow-hidden bg-[#5C73D0] backdrop-blur-xl border-t border-white/10 shadow-lg text-white"
            >
              <div className="px-6 py-4">
                {/* Theme Toggle Mobile */}
                {mounted && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="flex justify-center mb-6 pt-2" 
                  >
                    <button 
                      onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                      className="w-12 h-12 rounded-2xl border border-white/20 flex items-center justify-center text-white bg-white/10 hover:bg-white/20 transition-all duration-300"
                    >
                      {theme === "dark" ? (
                        <i className="fa-solid fa-sun text-yellow-300 text-lg"></i>
                      ) : (
                        <i className="fa-solid fa-moon text-lg"></i>
                      )}
                    </button>
                  </motion.div>
                )}

                {navLinks.map((link, i) => (
                  <motion.div
                    key={link.label}
                    initial={{ opacity: 0, x: -16 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.06, duration: 0.3 }}
                  >
                    <Link
                      to={link.href}
                      className="mob-link"
                      onClick={(e) => {
                         handleAnchorClick(e, link);
                      }}
                    >
                      {link.label}
                    </Link>
                  </motion.div>
                ))}

                <motion.div
                  initial={{ opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: navLinks.length * 0.06 + 0.05 }}
                  className="pt-5 pb-2"
                >
                  <Link to={isAuthenticated ? "/logout" : "/login"} 
                        onClick={isAuthenticated ? () => {
                          localStorage.removeItem("token");
                          window.location.href = "/";
                        } : undefined}
                        className="mob-link mb-4">
                    {isAuthenticated ? "Logout" : "Login"}
                  </Link>
                </motion.div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>
    </>
  );
}
