import { useState, useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Pill, ChevronRight, Star, RefreshCw, AlertTriangle, CheckCircle, Database, FlaskConical, ShieldCheck, Zap, Baby, Leaf, Grid3X3, Download, Volume2, Image, Bell, ChevronDown, Mail, Lightbulb } from "lucide-react";
import NavBar from "./navbar";
import Footer from "./footer";
import { isFavorite, toggleFavorite } from "../utils/storage";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8787";

// ─── Helpers ──────────────────────────────────────────────────────────────────
function safeParse(v) {
  if (!v) return null;
  if (typeof v === "object") return v;
  try { return JSON.parse(v); } catch { return null; }
}
function toArr(v) {
  if (!v) return [];
  const p = safeParse(v);
  if (Array.isArray(p)) return p.filter(Boolean);
  if (typeof v === "string") return v.split(/\n|(?<=[.;])\s+/).map(s => s.trim()).filter(s => s.length > 3);
  return [];
}
function hasData(v) {
  if (!v) return false;
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === "string") {
    const low = v.toLowerCase().trim();
    const empties = ["non disponible", "aucune", "not found", "n/a", "aucun", "no information"];
    return v.trim().length > 3 && !empties.some(e => low.includes(e));
  }
  return false;
}

// ─── Detail Card Component ─────────────────────────────────────────────────────────
function ConfidenceMeter({ score }) {
  const pct = Math.max(0, Math.min(100, score || 0));
  const color = pct >= 85 ? "#10b981" : pct >= 65 ? "#f59e0b" : "#ef4444";
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <div style={{ flex: 1, height: 8, background: "#f1f5f9", borderRadius: 99, overflow: "hidden" }}>
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 1, ease: "easeOut" }}
          style={{ height: "100%", background: color, borderRadius: 99 }}
        />
      </div>
      <span style={{ fontSize: "0.8rem", fontWeight: 700, color: color }}>{pct}%</span>
    </div>
  );
}

// ─── Pro Tip Card Component ─────────────────────────────────────────────────────
function ProTipCard({ utilization }) {
  const tips = [
    "Vérifiez toujours la date de péremption avant de prendre tout médicament.",
    "Conservez les médicaments dans un endroit frais et sec, à l'abri de la lumière directe.",
    "Ne partagez jamais vos médicaments prescrits avec d'autres personnes.",
    "Informez votre médecin de tous les médicaments que vous prenez, y compris les suppléments.",
    "Suivez toujours la posologie indiquée par votre médecin ou pharmacien.",
    "Les antibiotiques doivent être terminés même si les symptômes disparaissent.",
    "Gardez les médicaments hors de portée des enfants et des animaux domestiques.",
    "Signalez tout effet secondaire inhabituel à votre professionnel de santé."
  ];

  const [currentTip, setCurrentTip] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTip((prev) => (prev + 1) % tips.length);
    }, 4000);
    return () => clearInterval(timer);
  }, [tips.length]);

  return (
    <div className="ddr-pro-tip">
      <div className="ddr-pro-tip-bg">
        <div className="ddr-pro-tip-blur-1"></div>
        <div className="ddr-pro-tip-blur-2"></div>
      </div>
      <div className="ddr-pro-tip-content">
        <div className="ddr-pro-tip-header">
          <div className="ddr-pro-tip-icon">
            <Lightbulb size={20} />
          </div>
          <h3 className="ddr-pro-tip-title">CONSEIL PRO</h3>
        </div>
        <div className="ddr-pro-tip-text">
          <AnimatePresence mode="wait">
            <motion.p 
              key={currentTip}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ duration: 0.4 }}
            >
              {tips[currentTip]}
            </motion.p>
          </AnimatePresence>
        </div>
        <div className="ddr-pro-tip-footer">
          <div className="ddr-pro-tip-progress">
            <p className="ddr-pro-tip-progress-label">Utilisation</p>
            <p className="ddr-pro-tip-progress-value">{utilization}%</p>
          </div>
          <div className="ddr-pro-tip-progress-bar">
            <motion.div 
              initial={{ width: 0 }}
              animate={{ width: `${utilization}%` }}
              transition={{ duration: 1, delay: 0.5 }}
              className="ddr-pro-tip-progress-fill"
            ></motion.div>
          </div>
          <p className="ddr-pro-tip-powered">Propulsé par l'IA</p>
        </div>
      </div>
    </div>
  );
}

// ─── Section Block ────────────────────────────────────────────────────────────
function Section({ label, value, items, source }) {
  const data = items !== undefined ? items : toArr(value) || (value ? [value] : []);
  if (!hasData(items !== undefined ? items : value)) return null;
  const list = items !== undefined ? items : data;
  const isLong = !Array.isArray(list) && typeof list === "string" && list.length > 80;

  return (
    <div style={{ marginBottom: "1.1rem" }}>
      <p style={{ fontSize: "0.78rem", fontWeight: 700, color: "#3498db", margin: "0 0 0.35rem", textTransform: "uppercase", letterSpacing: "0.04em" }}>
        {label}
      </p>
      {Array.isArray(list) && list.length > 0 ? (
        <ul style={{ margin: 0, paddingLeft: "1.2rem", listStyle: "disc" }}>
          {list.map((item, i) => (
            <li key={i} style={{ fontSize: "0.875rem", color: "#344054", lineHeight: 1.6, marginBottom: 2 }}>{String(item)}</li>
          ))}
        </ul>
      ) : isLong ? (
        <p style={{ fontSize: "0.875rem", color: "#344054", lineHeight: 1.7, margin: 0 }}>{value.trim()}</p>
      ) : (
        <ul style={{ margin: 0, paddingLeft: "1.2rem", listStyle: "disc" }}>
          {data.map((item, i) => <li key={i} style={{ fontSize: "0.875rem", color: "#344054", lineHeight: 1.6, marginBottom: 2 }}>{String(item)}</li>)}
        </ul>
      )}
    </div>
  );
}

// ─── Tab definitions ──────────────────────────────────────────────────────────
const TABS = [
  { id: "overview",      label: "Vue d'ensemble",    icon: Pill },
  { id: "dosage",        label: "Posologie",          icon: FlaskConical },
  { id: "warnings",      label: "Mises en garde",     icon: AlertTriangle },
  { id: "interactions",  label: "Interactions",       icon: Zap },
  { id: "pregnancy",     label: "Grossesse",          icon: Baby },
  { id: "side_effects",  label: "Effets indésirables",icon: ShieldCheck },
  { id: "composition",   label: "Composition",        icon: Grid3X3 },
  { id: "alternatives",  label: "Alternatives 🇲🇦",   icon: Leaf },
];

// ─── MAIN COMPONENT ───────────────────────────────────────────────────────────
export default function DrugDetails() {
  const [searchParams] = useSearchParams();
  const drugName   = searchParams.get("drug") || "";
  const priceParam = searchParams.get("price") || "";
  const navigate   = useNavigate();

  const [data,     setData]     = useState(null);
  const [moroccan, setMoroccan] = useState(null);
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState(null);
  const [stale,    setStale]    = useState(false);
  const [activeTab, setActiveTab] = useState("overview");
  const [fav,      setFav]      = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [emailInput, setEmailInput] = useState("");
  const [showImagesDropdown, setShowImagesDropdown] = useState(false);
  const [visibleItems, setVisibleItems] = useState(new Set());
  const [activeSection, setActiveSection] = useState("overview");
  const [sectionProgress, setSectionProgress] = useState({});
  const mainContentRef = useRef(null);

  useEffect(() => {
    if (drugName.trim()) fetchDetails(drugName);
  }, [drugName]);

  useEffect(() => {
    if (data?.brand_name) setFav(isFavorite(data.brand_name));
  }, [data]);

  const fetchDetails = async (name) => {
    setLoading(true); setError(null); setData(null);
    try {
      // NEW layered endpoint
      const res = await fetch(`${API_URL}/api/drugs/details?name=${encodeURIComponent(name)}`);
      const result = await res.json();
      if (result.success) {
        setData(result.data);
        setMoroccan({ primary: { PPV: result.data.price_mad, PH: result.data.ph_mad }, alternatives: result.data.moroccan_alternatives || [] });
        setStale(result.stale || false);
      } else {
        setError(result.error || "Erreur lors du chargement");
      }
    } catch {
      // Fallback to old endpoint
      try {
        const res2 = await fetch(`${API_URL}/api/drug/details`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ drugName: name }),
        });
        const r2 = await res2.json();
        if (r2.success) { setData(r2.data); }
        else setError(r2.error || "Erreur de connexion au serveur");
      } catch {
        setError("Erreur de connexion au serveur");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = async () => {
    if (!drugName || refreshing) return;
    setRefreshing(true);
    try {
      await fetch(`${API_URL}/api/drugs/refresh`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: drugName }),
      });
      await fetchDetails(drugName);
    } catch {}
    finally { setRefreshing(false); }
  };

  const handleFav = () => {
    const added = toggleFavorite(data);
    setFav(added);
  };

  const fs = safeParse(data?.field_sources) || {};
  const compositions = toArr(data?.compositions);
  const presentations = toArr(data?.presentations);
  const generiques = toArr(data?.generiques_info);
  const conditions = toArr(data?.conditions_prescription);
  const seCommon = toArr(data?.side_effects_common);
  const seSerious = toArr(data?.side_effects_serious);
  const alternatives = moroccan?.alternatives || data?.moroccan_alternatives || [];

  const price = data?.price_mad || priceParam || null;
  const phPrice = data?.ph_mad || null;
  const confidence = data?.confidence_score || 0;

  const breadcrumbs = [
    { label: "Accueil", onClick: () => navigate("/") },
    { label: "Médicaments", onClick: () => navigate(-1) },
    { label: data?.brand_name || drugName },
  ];

  const contents = [
    { id: "overview", title: "Vue d'ensemble" },
    { id: "dosage", title: "Posologie" },
    { id: "warnings", title: "Mises en garde" },
    { id: "interactions", title: "Interactions" },
    { id: "pregnancy", title: "Grossesse" },
    { id: "side_effects", title: "Effets indésirables" },
    { id: "composition", title: "Composition" },
    { id: "alternatives", title: "Alternatives 🇲🇦" },
  ];

  // Intersection Observer for scroll animations
  useEffect(() => {
    const timer = setTimeout(() => {
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              const id = entry.target.dataset.id;
              setVisibleItems((prev) => new Set([...prev, id]));
            }
          });
        },
        { threshold: 0.1 }
      );

      const items = document.querySelectorAll('.ddr-contents-item');
      items.forEach((item) => observer.observe(item));

      return () => {
        items.forEach((item) => observer.unobserve(item));
      };
    }, 100);

    return () => clearTimeout(timer);
  }, []);

  // Scroll spy for active section highlighting and progress
  useEffect(() => {
    const mainContent = mainContentRef.current;
    if (!mainContent) return;

    const sections = mainContent.querySelectorAll('.ddr-section');
    
    if (sections.length === 0) return;
    
    const observerOptions = {
      root: null,
      rootMargin: '-20% 0px -80% 0px',
      threshold: 0
    };

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          const id = entry.target.id;
          setActiveSection(id);
        }
      });
    }, observerOptions);

    sections.forEach((section) => observer.observe(section));

    // Scroll progress calculation
    const handleScroll = () => {
      const progress = {};
      const scrollY = window.scrollY;
      const windowHeight = window.innerHeight;

      sections.forEach((section) => {
        const rect = section.getBoundingClientRect();
        const sectionTop = rect.top;
        const sectionBottom = rect.bottom;
        const sectionHeight = rect.height;

        // Calculate progress based on scroll position
        let sectionProgress = 0;
        
        // Section starts when top enters viewport (sectionTop = windowHeight)
        // Section ends when bottom leaves viewport (sectionBottom = 0)
        const scrollRange = windowHeight + sectionHeight;
        const scrollPosition = windowHeight - sectionTop;
        
        if (scrollPosition >= 0 && scrollPosition <= scrollRange) {
          sectionProgress = Math.min(1, Math.max(0, scrollPosition / scrollRange));
        } else if (scrollPosition > scrollRange) {
          sectionProgress = 1;
        }

        progress[section.id] = sectionProgress;
      });
      
      setSectionProgress(progress);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    
    // Delay initial calculation to ensure sections are rendered
    const timeoutId = setTimeout(() => {
      handleScroll();
    }, 200);

    return () => {
      sections.forEach((section) => observer.unobserve(section));
      window.removeEventListener('scroll', handleScroll);
      clearTimeout(timeoutId);
    };
  }, [data]);

  return (
    <>
      <style>{CSS}</style>
      <NavBar />
      <div className="ddr-root">
        <div className="ddr-container">

          {/* Breadcrumb */}
          <nav className="ddr-bc">
            {breadcrumbs.map((b, i) => (
              <span key={i} style={{ display: "flex", alignItems: "center" }}>
                {i > 0 && <ChevronRight size={12} style={{ color: "#d0d5dd", margin: "0 2px" }} />}
                {b.onClick
                  ? <button className="ddr-bc-link" onClick={b.onClick}>{b.label}</button>
                  : <span className="ddr-bc-cur">{b.label}</span>}
              </span>
            ))}
          </nav>

          {loading && (
            <div className="ddr-card" style={{ textAlign: "center", padding: "4rem" }}>
              <div className="ddr-spinner" />
              <p style={{ color: "#667085", fontSize: "0.9rem" }}>Chargement des informations...</p>
            </div>
          )}

          {error && (
            <div className="ddr-card" style={{ textAlign: "center", padding: "3rem", borderColor: "rgba(231,76,60,.3)" }}>
              <p style={{ color: "#e74c3c", marginBottom: "1rem" }}>{error}</p>
              <button className="ddr-btn-outline" onClick={() => navigate(-1)}>← Retour</button>
            </div>
          )}

          {!loading && !error && data && (
            <>
              {/* Hero Section */}
              <div className="ddr-hero-section">
                <div className="ddr-hero-left">
                  <p className="ddr-last-reviewed">DERNIÈRE RÉVISION OCTOBRE 2022</p>
                  <h1 className="ddr-drug-name">{data.brand_name || drugName}</h1>
                  {data.generic_name && <p className="ddr-generic-name">{data.generic_name}</p>}
                </div>

                {/* Notification Box */}
                <div className="ddr-notification-box">
                  <Bell size={20} className="ddr-bell-icon" />
                  <p className="ddr-notification-title">Soyez notifié des changements</p>
                  <p className="ddr-notification-subtitle">Entrez votre email pour commencer.</p>
                  <div className="ddr-email-input">
                    <Mail size={16} className="ddr-mail-icon" />
                    <input 
                      type="email" 
                      placeholder="votre.email@example.com"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                    />
                    <button className="ddr-continue-btn">Continuer</button>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="ddr-action-buttons">
                <button className="ddr-action-btn">
                  <Download size={16} />
                  Télécharger PDF
                </button>
                <button className="ddr-action-btn">
                  <Volume2 size={16} />
                  Écouter CMI
                </button>
                <div className="ddr-dropdown">
                  <button 
                    className="ddr-action-btn ddr-dropdown-btn"
                    onClick={() => setShowImagesDropdown(!showImagesDropdown)}
                  >
                    <Image size={16} />
                    Images du médicament
                    <ChevronDown size={14} />
                  </button>
                  {showImagesDropdown && (
                    <div className="ddr-dropdown-menu">
                      <p>Aucune image disponible</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Two Column Layout */}
              <div className="ddr-two-column">
                {/* Left Sidebar - Contents */}
                <div className="ddr-sidebar">
                  <div className="ddr-contents">
                    <h3 className="ddr-contents-title">CONTENU</h3>
                    <p className="ddr-contents-subtitle">Information sur le médicament</p>
                    <ul className="ddr-contents-list">
                      {contents.map((item, index) => (
                        <li 
                          key={item.id} 
                          className={`ddr-contents-item ${visibleItems.has(item.id) ? 'visible' : ''}`}
                          data-id={item.id}
                          style={{ transitionDelay: `${index * 100}ms` }}
                        >
                          <a 
                            href={`#${item.id}`}
                            className={`ddr-contents-link ${activeSection === item.id ? "active" : ""} ${(sectionProgress[item.id] || 0) > 0 ? "has-progress" : ""}`}
                            style={{ '--row-progress': sectionProgress[item.id] || 0 }}
                            onClick={(e) => {
                              e.preventDefault();
                              const element = document.getElementById(item.id);
                              if (element) {
                                element.scrollIntoView({ behavior: 'smooth', block: 'start' });
                              }
                            }}
                          >
                            {item.title}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Notification Box in Sidebar */}
                  <div className="ddr-sidebar-notification">
                    <div className="ddr-sidebar-notification-content">
                      <Bell size={24} className="ddr-sidebar-bell" />
                      <div>
                        <h4 className="ddr-sidebar-notification-title">Les informations peuvent changer</h4>
                        <p className="ddr-sidebar-notification-text">Soyez notifié pour toujours avoir les dernières informations. Ne manquez pas les mises à jour importantes sur {data.brand_name || drugName}</p>
                      </div>
                    </div>
                    <button className="ddr-keep-informed-btn">Me tenir informé</button>
                  </div>

                  {/* Pro Tip Card */}
                  <ProTipCard utilization={Math.min(100, confidence || 85)} />
                </div>

                {/* Right Main Content */}
                <div className="ddr-main-content" ref={mainContentRef}>
                  <div className="ddr-tab-content">
                    {/* ── Overview ─── */}
                    <section id="overview" className="ddr-section">
                      <h2 className="ddr-section-title">Vue d'ensemble</h2>
                      <Section label="Indications thérapeutiques"   value={data.indications}            source={fs.indications_source} />
                      <Section label="Pharmacologie clinique"        value={data.clinical_pharmacology}  source={fs.clinical_pharmacology_source} />
                      {!hasData(data.indications) && !hasData(data.clinical_pharmacology) && (
                        <p style={{ color: "#667085", fontSize: "0.88rem" }}>Aucune information clinique disponible pour ce médicament.</p>
                      )}
                    </section>

                    {/* ── Dosage ─── */}
                    <section id="dosage" className="ddr-section">
                      <h2 className="ddr-section-title">Posologie</h2>
                      <Section label="Posologie adulte"             value={data.adult_dosage}            source={fs.adult_dosage_source} />
                      <Section label="Posologie pédiatrique"        value={data.pediatric_dosage}        source={fs.pediatric_dosage_source} />
                      <Section label="Posologie générale"           value={data.dosage}                  source={fs.dosage_source} />
                      <Section label="Utilisation pédiatrique"      value={data.pediatric_use}           source={fs.pediatric_use_source} />
                      <Section label="Utilisation gériatrique"      value={data.geriatric_use}           source={fs.geriatric_use_source} />
                      {!hasData(data.adult_dosage) && !hasData(data.dosage) && !hasData(data.pediatric_dosage) && (
                        <p style={{ color: "#667085", fontSize: "0.88rem" }}>Aucune information posologique disponible.</p>
                      )}
                    </section>

                    {/* ── Warnings ─── */}
                    <section id="warnings" className="ddr-section">
                      <h2 className="ddr-section-title">Mises en garde</h2>
                      <Section label="Mises en garde et précautions" value={data.warnings}               source={fs.warnings_source} />
                      <Section label="Contre-indications"             value={data.contraindications}      source={fs.contraindications_source} />
                      <Section label="Conservation"                   value={data.storage}                source={fs.storage_source} />
                      {!hasData(data.warnings) && !hasData(data.contraindications) && (
                        <p style={{ color: "#667085", fontSize: "0.88rem" }}>Aucune mise en garde spécifique disponible.</p>
                      )}
                    </section>

                    {/* ── Interactions ─── */}
                    <section id="interactions" className="ddr-section">
                      <h2 className="ddr-section-title">Interactions</h2>
                      <Section label="Interactions médicamenteuses"  value={data.drug_interactions}      source={fs.drug_interactions_source} />
                      {!hasData(data.drug_interactions) && (
                        <p style={{ color: "#667085", fontSize: "0.88rem" }}>Aucune information sur les interactions disponible.</p>
                      )}
                    </section>

                    {/* ── Pregnancy ─── */}
                    <section id="pregnancy" className="ddr-section">
                      <h2 className="ddr-section-title">Grossesse</h2>
                      <Section label="Grossesse et allaitement"     value={data.pregnancy}               source={fs.pregnancy_source} />
                      {!hasData(data.pregnancy) && (
                        <p style={{ color: "#667085", fontSize: "0.88rem" }}>Aucune information disponible sur l'utilisation pendant la grossesse.</p>
                      )}
                    </section>

                    {/* ── Side Effects ─── */}
                    <section id="side_effects" className="ddr-section">
                      <h2 className="ddr-section-title">Effets indésirables</h2>
                      {seCommon.length > 0 && <Section label="Effets indésirables fréquents" items={seCommon} source={fs.side_effects_common_source} />}
                      {seSerious.length > 0 && <Section label="Effets indésirables graves"   items={seSerious} source={fs.side_effects_serious_source} />}
                      {seCommon.length === 0 && seSerious.length === 0 && (
                        <p style={{ color: "#667085", fontSize: "0.88rem" }}>Aucun effet indésirable disponible.</p>
                      )}
                    </section>

                    {/* ── Composition & Presentations ─── */}
                    <section id="composition" className="ddr-section">
                      <h2 className="ddr-section-title">Composition</h2>
                      {/* Compositions */}
                      {compositions.length > 0 && (
                        <div style={{ marginBottom: "1.5rem" }}>
                          <p style={{ fontSize: "0.78rem", fontWeight: 700, color: "#3498db", margin: "0 0 0.5rem", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                            Composition
                          </p>
                          <div className="ddr-comp-grid">
                            {compositions.map((c, i) => {
                              const name = c.denominationSubstance || c.substance || c.nom || String(c);
                              const dosage = c.dosage || c.quantite;
                              const isSA = c.natureComposant === "SA";
                              return (
                                <div key={i} className="ddr-comp-row">
                                  <span style={{ fontWeight: isSA ? 700 : 400, color: "#1d2939" }}>
                                    {name}
                                    {isSA && <span className="ddr-sa-badge">SA</span>}
                                  </span>
                                  {dosage && <span className="ddr-dosage-pill">{dosage}</span>}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Presentations */}
                      {presentations.length > 0 && (
                        <div style={{ marginBottom: "1.5rem" }}>
                          <p style={{ fontSize: "0.78rem", fontWeight: 700, color: "#3498db", margin: "0 0 0.5rem", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                            Présentations
                          </p>
                          <div className="ddr-pres-grid">
                            {presentations.slice(0, 6).map((p, i) => {
                              const label = p.libelle || p.nom || p.label || JSON.stringify(p);
                              const prix = p.prix || p.prixPublic;
                              const remb = p.tauxRemboursement;
                              const cip = p.codeGTIN || p.codeCIP13;
                              return (
                                <div key={i} className="ddr-pres-card">
                                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                                    <p style={{ margin: 0, fontSize: "0.85rem", fontWeight: 600, color: "#1d2939", flex: 1, marginRight: 8 }}>{label}</p>
                                    {prix && <span style={{ color: "#10b981", fontWeight: 700, fontSize: "0.95rem", whiteSpace: "nowrap" }}>{prix} €</span>}
                                  </div>
                                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
                                    {cip && <span style={{ fontFamily: "monospace", fontSize: "0.7rem", color: "#667085" }}>{cip}</span>}
                                    {remb && <span className="ddr-remb-badge">{remb}% remb.</span>}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Génériques */}
                      {generiques.length > 0 && (
                        <div>
                          <p style={{ fontSize: "0.78rem", fontWeight: 700, color: "#10b981", margin: "0 0 0.5rem", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                            Groupe générique
                          </p>
                          {generiques.map((g, i) => (
                            <div key={i} className="ddr-gen-box">
                              {g.type && <span className="ddr-gen-badge">{g.type}</span>}
                              <span style={{ fontSize: "0.82rem", color: "#166534" }}>{g.libelle || g.denomination || String(g)}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {compositions.length === 0 && presentations.length === 0 && generiques.length === 0 && (
                        <p style={{ color: "#667085", fontSize: "0.88rem" }}>Aucune information sur la composition disponible.</p>
                      )}
                    </section>

                    {/* ── Moroccan Alternatives ─── */}
                    <section id="alternatives" className="ddr-section">
                      <h2 className="ddr-section-title">Alternatives 🇲🇦</h2>
                      {alternatives.length > 0 ? (
                        <div className="ddr-alt-grid">
                          {alternatives.map((a, i) => (
                            <button
                              key={i}
                              className="ddr-alt-card"
                              onClick={() => navigate(`/drug-details?drug=${encodeURIComponent(a.Nom || a.name)}&price=${a.PPV || ""}`)}
                            >
                              <span style={{ fontSize: "1rem" }}>💊</span>
                              <div style={{ flex: 1, textAlign: "left" }}>
                                <p style={{ margin: 0, fontWeight: 600, fontSize: "0.88rem", color: "#1d2939" }}>{a.Nom || a.name}</p>
                                {a["Substance Active"] && <p style={{ margin: 0, fontSize: "0.75rem", color: "#667085" }}>{a["Substance Active"]}</p>}
                                {a.Dosage && <p style={{ margin: 0, fontSize: "0.72rem", color: "#98a2b3" }}>{a.Dosage}</p>}
                              </div>
                              {a.PPV && <span style={{ fontWeight: 700, color: "#10b981", fontSize: "0.88rem", whiteSpace: "nowrap" }}>{a.PPV} DH</span>}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <p style={{ color: "#667085", fontSize: "0.88rem" }}>Aucun médicament générique marocain trouvé pour cette substance active.</p>
                      )}
                    </section>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
      <Footer />
    </>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');

  .ddr-root {
    font-family: 'Inter', 'Segoe UI', sans-serif;
    background: #ffffff;
    color: #1d2939;
    min-height: 100vh;
    padding-top: 90px;
    padding-bottom: 4rem;
  }

  .ddr-container {
    max-width: 1200px;
    margin: 0 auto;
    padding: 0 1.5rem;
  }

  /* Breadcrumb */
  .ddr-bc { 
    display: flex; 
    align-items: center; 
    gap: 4px; 
    font-size: 0.875rem; 
    color: #667085; 
    margin-bottom: 1.5rem; 
    flex-wrap: wrap; 
  }
  .ddr-bc-link { 
    color: #0066cc; 
    cursor: pointer; 
    background: none; 
    border: none; 
    font-size: inherit; 
    padding: 0; 
    font-family: inherit; 
    text-decoration: none;
  }
  .ddr-bc-link:hover { text-decoration: underline; }
  .ddr-bc-cur { color: #667085; font-weight: 500; }

  /* Card */
  .ddr-card {
    background: var(--bg-main, #fff);
    border: 1px solid #eaecf0;
    border-radius: 14px;
    padding: 1.5rem;
    box-shadow: 0 1px 6px rgba(16,24,40,0.06);
    margin-bottom: 1rem;
  }

  /* Spinner */
  .ddr-spinner {
    width: 48px; height: 48px; border: 4px solid rgba(52,152,219,0.2); border-top-color: #3498db;
    border-radius: 50%; animation: spin-anim 0.9s linear infinite; margin: 0 auto 1rem;
  }
  @keyframes spin-anim { to { transform: rotate(360deg); } }

  /* Buttons */
  .ddr-btn-outline {
    padding: 0.55rem 1.25rem; border: 1px solid #d0d5dd; border-radius: 8px;
    background: none; font-size: 0.875rem; color: #344054; cursor: pointer; font-family: inherit;
  }
  .ddr-btn-outline:hover { background: #f9fafb; }

  /* Hero Section */
  .ddr-hero-section {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 2rem;
    margin-bottom: 1.5rem;
    flex-wrap: wrap;
  }

  .ddr-hero-left {
    flex: 1;
    min-width: 300px;
  }

  .ddr-last-reviewed {
    font-size: 0.75rem;
    font-weight: 600;
    color: #667085;
    letter-spacing: 0.05em;
    margin-bottom: 0.5rem;
    text-transform: uppercase;
  }

  .ddr-drug-name {
    font-size: 2.5rem;
    font-weight: 800;
    color: #1d2939;
    margin: 0 0 0.5rem;
    line-height: 1.2;
  }

  .ddr-generic-name {
    font-size: 1.25rem;
    color: #667085;
    font-weight: 400;
    margin: 0 0 1.5rem;
    font-style: italic;
  }

  /* Notification Box (Hero Right) */
  .ddr-notification-box {
    background: #f0f9ff;
    border: 1px solid #bae6fd;
    border-radius: 12px;
    padding: 1.5rem;
    max-width: 350px;
    flex-shrink: 0;
  }

  .ddr-bell-icon {
    color: #0284c7;
    margin-bottom: 0.75rem;
  }

  .ddr-notification-title {
    font-size: 1rem;
    font-weight: 600;
    color: #0c4a6e;
    margin: 0 0 0.5rem;
  }

  .ddr-notification-subtitle {
    font-size: 0.875rem;
    color: #0369a1;
    margin: 0 0 1rem;
  }

  .ddr-email-input {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    background: #fff;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    padding: 0.5rem;
  }

  .ddr-mail-icon {
    color: #94a3b8;
    flex-shrink: 0;
  }

  .ddr-email-input input {
    flex: 1;
    border: none;
    outline: none;
    font-size: 0.875rem;
    font-family: inherit;
    color: #1d2939;
  }

  .ddr-email-input input::placeholder {
    color: #94a3b8;
  }

  .ddr-continue-btn {
    background: #0284c7;
    color: #fff;
    border: none;
    border-radius: 6px;
    padding: 0.5rem 1rem;
    font-size: 0.875rem;
    font-weight: 500;
    cursor: pointer;
    font-family: inherit;
    transition: background 0.2s;
  }

  .ddr-continue-btn:hover {
    background: #0369a1;
  }

  /* Action Buttons */
  .ddr-action-buttons {
    display: flex;
    gap: 0.75rem;
    margin-bottom: 2rem;
    flex-wrap: wrap;
  }

  .ddr-action-btn {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.625rem 1rem;
    background: #fff;
    border: 1px solid #d1d5db;
    border-radius: 8px;
    color: #374151;
    font-size: 0.875rem;
    font-weight: 500;
    cursor: pointer;
    font-family: inherit;
    transition: all 0.2s;
  }

  .ddr-action-btn:hover {
    background: #f9fafb;
    border-color: #9ca3af;
  }

  .ddr-dropdown {
    position: relative;
  }

  .ddr-dropdown-btn {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .ddr-dropdown-menu {
    position: absolute;
    top: calc(100% + 4px);
    left: 0;
    background: #fff;
    border: 1px solid #d1d5db;
    border-radius: 8px;
    padding: 0.75rem;
    min-width: 150px;
    box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
    z-index: 10;
  }

  .ddr-dropdown-menu p {
    margin: 0;
    font-size: 0.875rem;
    color: #667085;
  }

  /* Two Column Layout */
  .ddr-two-column {
    display: flex;
    gap: 2rem;
    align-items: flex-start;
  }

  /* Sidebar */
  .ddr-sidebar {
    width: 280px;
    flex-shrink: 0;
    position: sticky;
    top: 100px;
  }

  .ddr-contents {
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    padding: 1.25rem;
    margin-bottom: 1.5rem;
  }

  .ddr-contents-title {
    font-size: 0.875rem;
    font-weight: 700;
    color: #1d2939;
    margin: 0 0 0.5rem;
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }

  .ddr-contents-subtitle {
    font-size: 0.8rem;
    color: #667085;
    margin: 0 0 1rem;
  }

  .ddr-contents-list {
    list-style: none;
    padding: 0;
    margin: 0;
  }

  .ddr-contents-item {
    margin-bottom: 0.5rem;
    opacity: 0;
    transform: translateX(-20px);
    transition: all 0.5s cubic-bezier(0.4, 0, 0.2, 1);
  }

  .ddr-contents-item.visible {
    opacity: 1;
    transform: translateX(0);
  }

  .ddr-contents-item.visible:hover {
    transform: translateX(8px);
  }

  .ddr-contents-link {
    color: #0066cc;
    text-decoration: none;
    font-size: 0.875rem;
    line-height: 1.5;
    display: block;
    padding: 0.5rem 0.75rem;
    background: none;
    border: none;
    cursor: pointer;
    font-family: inherit;
    text-align: left;
    width: 100%;
    transition: all 0.3s ease;
    border-radius: 8px;
    position: relative;
  }

  .ddr-contents-link::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    bottom: 0;
    width: calc(var(--row-progress, 0) * 100%);
    background: linear-gradient(90deg, #0284c7 0%, #0369a1 100%);
    transition: width 0.05s linear;
    border-radius: 8px 0 0 8px;
    z-index: -1;
  }

  .ddr-contents-link::after {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: #e2e8f0;
    border-radius: 8px;
    z-index: -2;
  }

  .ddr-contents-link {
    color: #0066cc;
  }

  .ddr-contents-link.has-progress {
    color: #1d2939;
    font-weight: 600;
  }

  .ddr-contents-link:hover {
    color: #0284c7;
    background: rgba(2, 132, 199, 0.05);
    padding-left: 1rem;
  }

  .ddr-contents-link.active {
    font-weight: 600;
    color: #1d2939;
    background: rgba(2, 132, 199, 0.1);
    padding-left: 1rem;
  }

  /* Sidebar Notification */
  .ddr-sidebar-notification {
    background: linear-gradient(135deg, #14b8a6 0%, #0d9488 100%);
    border-radius: 12px;
    padding: 1.25rem;
    color: #fff;
  }

  .ddr-sidebar-notification-content {
    display: flex;
    gap: 0.75rem;
    margin-bottom: 1rem;
  }

  .ddr-sidebar-bell {
    flex-shrink: 0;
    color: #fff;
  }

  .ddr-sidebar-notification-title {
    font-size: 0.95rem;
    font-weight: 600;
    margin: 0 0 0.5rem;
  }

  .ddr-sidebar-notification-text {
    font-size: 0.8rem;
    margin: 0;
    line-height: 1.4;
    opacity: 0.95;
  }

  .ddr-keep-informed-btn {
    width: 100%;
    background: #fff;
    color: #0d9488;
    border: none;
    border-radius: 6px;
    padding: 0.625rem;
    font-size: 0.875rem;
    font-weight: 600;
    cursor: pointer;
    font-family: inherit;
    transition: background 0.2s;
  }

  .ddr-keep-informed-btn:hover {
    background: #f0fdfa;
  }

  /* Pro Tip */
  .ddr-pro-tip {
    position: relative;
    padding: 2rem;
    border-radius: 32px;
    overflow: hidden;
    box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
    transition: box-shadow 0.3s;
    background: linear-gradient(135deg, #0284c7 0%, #0369a1 100%);
    color: #fff;
    min-height: 280px;
    display: flex;
    flex-direction: column;
    margin-bottom: 1.5rem;
  }

  .ddr-pro-tip:hover {
    box-shadow: 0 25px 50px -12px rgba(2, 132, 199, 0.4);
  }

  .ddr-pro-tip-bg {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    pointer-events: none;
  }

  .ddr-pro-tip-blur-1 {
    position: absolute;
    top: 0;
    right: 0;
    width: 128px;
    height: 128px;
    background: rgba(255, 255, 255, 0.1);
    border-radius: 50%;
    margin-right: -64px;
    margin-top: -64px;
    filter: blur(24px);
  }

  .ddr-pro-tip-blur-2 {
    position: absolute;
    bottom: 0;
    left: 0;
    width: 96px;
    height: 96px;
    background: rgba(96, 165, 250, 0.2);
    border-radius: 50%;
    margin-left: -48px;
    margin-bottom: -48px;
    filter: blur(16px);
  }

  .ddr-pro-tip-content {
    position: relative;
    z-index: 10;
    flex: 1;
    display: flex;
    flex-direction: column;
  }

  .ddr-pro-tip-header {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    margin-bottom: 1.5rem;
  }

  .ddr-pro-tip-icon {
    width: 40px;
    height: 40px;
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.2);
    backdrop-filter: blur(12px);
    display: flex;
    align-items: center;
    justify-content: center;
    color: #fde047;
  }

  .ddr-pro-tip-title {
    font-size: 1.5rem;
    font-weight: 900;
    font-style: italic;
    text-transform: uppercase;
    letter-spacing: -0.02em;
    margin: 0;
  }

  .ddr-pro-tip-text {
    flex: 1;
    display: flex;
    align-items: center;
  }

  .ddr-pro-tip-text p {
    color: rgba(219, 234, 254, 0.95);
    font-size: 1rem;
    line-height: 1.6;
    font-weight: 500;
    margin: 0;
  }

  .ddr-pro-tip-footer {
    margin-top: 2rem;
  }

  .ddr-pro-tip-progress {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    margin-bottom: 0.25rem;
  }

  .ddr-pro-tip-progress-label {
    font-size: 0.625rem;
    font-weight: 900;
    text-transform: uppercase;
    opacity: 0.7;
    letter-spacing: 0.1em;
    color: #fff;
    margin: 0;
  }

  .ddr-pro-tip-progress-value {
    font-size: 0.75rem;
    font-weight: 900;
    color: #fff;
    margin: 0;
  }

  .ddr-pro-tip-progress-bar {
    width: 100%;
    height: 12px;
    background: rgba(0, 0, 0, 0.2);
    border-radius: 9999px;
    overflow: hidden;
    padding: 2px;
  }

  .ddr-pro-tip-progress-fill {
    height: 100%;
    background: #fff;
    border-radius: 9999px;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);
  }

  .ddr-pro-tip-powered {
    font-size: 0.625rem;
    font-weight: 900;
    opacity: 0.6;
    text-align: center;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    color: #fff;
    margin: 0.75rem 0 0 0;
  }

  /* Main Content */
  .ddr-main-content {
    flex: 1;
    min-width: 0;
  }

  .ddr-tab-content {
    background: #fff;
    border-radius: 12px;
    padding: 1.5rem;
  }

  .ddr-section {
    padding: 2rem 0;
    border-bottom: 1px solid #e5e7eb;
  }

  .ddr-section:last-child {
    border-bottom: none;
  }

  .ddr-section-title {
    font-size: 1.5rem;
    font-weight: 700;
    color: #1d2939;
    margin: 0 0 1.5rem;
    scroll-margin-top: 100px;
  }

  /* Section */
  .ddr-section-label {
    font-size: 0.78rem;
    font-weight: 700;
    color: #3498db;
    margin: 0 0 0.35rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  /* Composition rows */
  .ddr-comp-grid { display: flex; flex-direction: column; gap: 6px; background: #f8fafc; padding: 0.75rem; border-radius: 8px; border: 1px solid #eaecf0; }
  .ddr-comp-row { display: flex; justify-content: space-between; align-items: center; font-size: 0.82rem; color: #334155; gap: 8px; }
  .ddr-sa-badge { font-size: 0.58rem; background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; border-radius: 4px; padding: 0 0.25rem; margin-left: 4px; font-weight: 800; vertical-align: middle; }
  .ddr-dosage-pill { background: #f1f5f9; font-family: monospace; font-size: 0.72rem; color: #475569; padding: 2px 7px; border-radius: 4px; white-space: nowrap; }

  /* Presentations */
  .ddr-pres-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 0.75rem; }
  .ddr-pres-card { border: 1px solid #eaecf0; border-radius: 10px; padding: 0.9rem; background: var(--bg-alt, #f8fafc); transition: border-color 0.2s; }
  .ddr-pres-card:hover { border-color: #3b82f6; }
  .ddr-remb-badge { background: #ecfdf5; color: #065f46; font-size: 0.7rem; font-weight: 700; padding: 2px 7px; border-radius: 4px; }

  /* Generiques */
  .ddr-gen-box { display: flex; align-items: flex-start; gap: 8px; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 0.65rem 0.85rem; margin-bottom: 6px; }
  .ddr-gen-badge { font-size: 0.65rem; font-weight: 800; background: #16a34a; color: #fff; border-radius: 4px; padding: 0.1rem 0.3rem; flex-shrink: 0; text-transform: uppercase; }

  /* Alternatives */
  .ddr-alt-grid { display: flex; flex-direction: column; gap: 8px; }
  .ddr-alt-card {
    display: flex; align-items: center; gap: 12px;
    background: var(--bg-alt, #f8fafc); border: 1px solid #eaecf0;
    border-radius: 10px; padding: 0.9rem 1rem;
    cursor: pointer; transition: all 0.2s; font-family: inherit; width: 100%;
  }
  .ddr-alt-card:hover { border-color: #3b82f6; background: #eff6ff; }

  @media (max-width: 900px) {
    .ddr-two-column {
      flex-direction: column;
    }

    .ddr-sidebar {
      width: 100%;
      position: static;
    }

    .ddr-hero-section {
      flex-direction: column;
    }

    .ddr-notification-box {
      max-width: 100%;
    }
  }

  @media (max-width: 600px) {
    .ddr-drug-name {
      font-size: 1.75rem;
    }

    .ddr-action-buttons {
      flex-direction: column;
    }

    .ddr-action-btn {
      width: 100%;
      justify-content: center;
    }
  }
`;
