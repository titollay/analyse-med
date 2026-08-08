import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { Pill, FlaskConical, DollarSign, Droplets, Package, AlertCircle } from "lucide-react";
import NavBar from "./navbar";
import Footer from "./footer";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8787";

// Helper functions for formatting drug details to target the card layout
const getLaboratory = (drug) => {
  const name = drug?.Nom || "";
  const knownLabs = [
    "MAPHAR", "GALENICA", "VIATRIS", "FRESENIUS", "KABI", "PHARMA", "ISIO", 
    "SANOFI", "ROCHE", "NOVARTIS", "GSK", "PFIZER", "COOPER", "LAPROPHAN", 
    "BOTU", "PHARMELAC", "SUN", "HIKMA", "ZENITH", "AFRIC-PHAR", "PHARMA 5", 
    "STERIPHAR", "POLYMEDIC"
  ];
  for (const lab of knownLabs) {
    if (name.toUpperCase().includes(lab)) {
      return lab;
    }
  }
  if (name.toUpperCase().includes("DIPRIVAN")) return "MAPHAR";
  if (name.toUpperCase().includes("AMLODIPINE")) return "MAPHAR";
  
  // Extract last word if it looks like a lab name
  const words = name.trim().split(/\s+/);
  if (words.length > 1) {
    const lastWord = words[words.length - 1].toUpperCase();
    if (!/\d/.test(lastWord) && lastWord.length > 2) {
      return lastWord;
    }
  }
  return "LABORATOIRE";
};

const cleanDrugName = (name, lab) => {
  if (!name) return "";
  let cleaned = name;
  if (lab && lab !== "LABORATOIRE") {
    const regex = new RegExp(`\\s+${lab}\\b`, 'gi');
    cleaned = cleaned.replace(regex, '');
  }
  return cleaned;
};

const formatDrugTitle = (drug) => {
  const name = drug?.Nom || "";
  const dosage = drug?.Dosage || "";
  const presentation = drug?.Présentation || "";
  const type = drug?.Type || "";

  // Format dosage: e.g. "200 MG / 20 ML" -> "200MG 20ML", "0,5 G" -> "0,5G"
  const cleanDosage = dosage
    .replace(/\s+/g, " ")
    .replace(/(\d+)\s*(MG|G|ML|µG|%)/gi, "$1$2")
    .replace(/\//g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Try to parse presentation BOITE DE X into BX
  let bPart = "";
  const boiteMatch = presentation.match(/BOITE\s+DE\s+(\d+)/i);
  if (boiteMatch) {
    bPart = `B${boiteMatch[1]}`;
  }

  let mlPart = "";
  const mlMatch = presentation.match(/(\d+)\s*ML/i);
  if (mlMatch) {
    mlPart = `${mlMatch[1]}ML`;
  }

  // Abbreviate common types into clean codes
  let typePart = "";
  const upperType = type.toUpperCase();
  if (upperType.includes("INJECTABLE") || upperType.includes("INJECTION")) {
    typePart = "INJ";
  } else if (upperType.includes("COMPRIME")) {
    typePart = "COMP";
  } else if (upperType.includes("GELULE")) {
    typePart = "GEL";
  } else if (upperType.includes("SIROP")) {
    typePart = "SIR";
  } else if (upperType.includes("POMMADE")) {
    typePart = "POM";
  } else if (upperType.includes("CREME")) {
    typePart = "CRM";
  }

  const parts = [
    name,
    cleanDosage,
    bPart,
    mlPart,
    typePart
  ].filter(Boolean);

  // Avoid repeating units or numbers if they are already sub-strings of other parts
  const normalize = (str) => str.replace(/[^A-Z0-9]/gi, "").toUpperCase();
  const cleanParts = [];
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    let covered = false;
    const normPart = normalize(part);
    if (!normPart) continue;

    for (let j = 0; j < cleanParts.length; j++) {
      const normClean = normalize(cleanParts[j]);
      if (normClean.includes(normPart) || normPart.includes(normClean)) {
        covered = true;
        break;
      }
    }
    if (!covered) {
      cleanParts.push(part);
    }
  }

  return cleanParts.join(" ").replace(/\s+/g, " ").trim().toUpperCase();
};

const formatPrice = (priceStr) => {
  if (!priceStr) return "";
  let cleaned = priceStr.replace(/PPV|PH/gi, "").trim();
  cleaned = cleaned.replace(/(\d+)\s+(\d+)/g, "$1$2");
  cleaned = cleaned.replace(/,/g, ".");
  return cleaned;
};

function MedicalDrugCard({ drug, onClick }) {
  const lab = getLaboratory(drug);
  const cleanName = cleanDrugName(drug?.Nom, lab);
  const formattedTitle = formatDrugTitle({ ...drug, Nom: cleanName });
  const formattedPrice = formatPrice(drug?.PPV);
  const substance = drug?.['Substance Active'] || "";

  return (
    <div className="medical-drug-card hover:shadow-lg" onClick={onClick}>
      <div className="card-left">
        {substance && (
          <span className="substance-badge">
            {substance.toUpperCase()}
          </span>
        )}
        <h3 className="drug-title-text">{formattedTitle}</h3>
        {lab && <span className="lab-text">{lab}</span>}
      </div>
      <div className="card-right">
        <span className="price-text">{formattedPrice}</span>
      </div>
    </div>
  );
}

export default function DrugResults() {
  const [searchParams] = useSearchParams();
  const query = searchParams.get("q") || "";
  const navigate = useNavigate();

  const [drug, setDrug] = useState(null);
  const [alternatives, setAlternatives] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showDetails, setShowDetails] = useState(true);

  useEffect(() => {
    if (query.trim()) {
      searchDrugs(query);
    }
  }, [query]);

  const searchDrugs = async (searchQuery) => {
    setLoading(true);
    setError(null);
    setDrug(null);
    setAlternatives([]);
    setCurrentPage(1);
    try {
      const response = await fetch(`${API_URL}/api/medicaments/search`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ query: searchQuery }),
      });

      const data = await response.json();
      if (data.success) {
        setDrug(data.drug);
        setAlternatives(data.alternatives || []);
      } else {
        setError(data.error || "Erreur lors de la recherche");
      }
    } catch (err) {
      setError("Erreur de connexion au serveur");
    } finally {
      setLoading(false);
    }
  };

  const closeDetails = () => {
    setShowDetails(false);
    navigate("/");
  };

  // Pagination calculations
  const itemsPerPage = 3;
  const totalPages = Math.ceil(alternatives.length / itemsPerPage);
  const displayedAlternatives = alternatives.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const handlePageChange = (page) => {
    setCurrentPage(page);
    const altTitle = document.getElementById("alternatives-title");
    if (altTitle) {
      altTitle.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const getPageNumbers = () => {
    const pages = [];
    const maxVisiblePages = 5;
    if (totalPages <= maxVisiblePages) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      if (currentPage <= 3) {
        pages.push(1, 2, 3, 4, '...', totalPages);
      } else if (currentPage >= totalPages - 2) {
        pages.push(1, '...', totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
      } else {
        pages.push(1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages);
      }
    }
    return pages;
  };

  return (
    <>
     
      
      <style>{`
        .medical-drug-card {
          background: #ffffff;
          border: 1px solid #f2f4f7;
          border-radius: 12px;
          padding: 1.5rem 2rem;
          display: flex;
          justify-content: space-between;
          align-items: center;
          box-shadow: 0px 1px 3px rgba(16, 24, 40, 0.06), 0px 1px 2px rgba(16, 24, 40, 0.04);
          margin-bottom: 1.5rem;
          transition: all 0.2s ease;
          cursor: pointer;
        }

        .dark .medical-drug-card {
          background: var(--bg-main);
          border: 1px solid var(--admin-card-border, rgba(255, 255, 255, 0.08));
          box-shadow: 0 4px 6px rgba(0, 0, 0, 0.3);
        }

        .medical-drug-card:hover {
          transform: translateY(-2px);
          box-shadow: 0px 4px 12px rgba(16, 24, 40, 0.08);
          border-color: #d0d5dd;
        }

        .dark .medical-drug-card:hover {
          border-color: rgba(52, 152, 219, 0.4);
          box-shadow: 0px 4px 16px rgba(0, 0, 0, 0.5);
        }

        .card-left {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          gap: 0.5rem;
        }

        .substance-badge {
          background-color: #f2f4f7;
          color: #344054;
          font-size: 0.75rem;
          font-weight: 500;
          padding: 0.25rem 0.75rem;
          border-radius: 9999px;
          text-transform: uppercase;
          letter-spacing: 0.05em;
        }

        .dark .substance-badge {
          background-color: rgba(255, 255, 255, 0.08);
          color: rgba(255, 255, 255, 0.85);
        }

        .drug-title-text {
          font-size: 1.25rem;
          font-weight: 600;
          color: #344054;
          margin: 0;
          line-height: 1.4;
          text-transform: uppercase;
        }

        .dark .drug-title-text {
          color: var(--color-heading);
        }

        .lab-text {
          font-size: 0.85rem;
          font-weight: 500;
          color: #667085;
          text-transform: uppercase;
          letter-spacing: 0.02em;
        }

        .dark .lab-text {
          color: var(--color-body);
        }

        .card-right {
          display: flex;
          align-items: center;
        }

        .price-text {
          font-size: 1.15rem;
          font-weight: 500;
          color: #1d2939;
          white-space: nowrap;
        }

        .dark .price-text {
          color: var(--color-heading);
        }

        .drug-results-root {
          font-family: 'DM Sans', sans-serif;
          background: var(--bg-alt);
          color: var(--color-heading);
          min-height: 100vh;
          padding: 2rem 1rem;
          padding-top: 100px;
        }

        .drug-card {
          background: var(--bg-main);
          border: 1px solid rgba(52, 152, 219, 0.2);
          border-radius: 16px;
          padding: 2rem;
          cursor: pointer;
          transition: all 0.3s ease;
          box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
          display: flex;
          flex-direction: column;
          gap: 1.5rem;
        }

        .drug-header {
          text-align: center;
        }

        .drug-title {
          font-size: 2.5rem;
          font-weight: 700;
          color: var(--color-heading);
          margin-bottom: 0.5rem;
        }

        .drug-substance {
          font-size: 1.2rem;
          color: #3498db;
          font-weight: 500;
          margin-bottom: 0.5rem;
        }

        .drug-status {
          display: inline-block;
          padding: 0.5rem 1rem;
          border-radius: 20px;
          font-size: 0.85rem;
          font-weight: 600;
          text-transform: uppercase;
          background: rgba(231, 76, 60, 0.1);
          color: #e74c3c;
          border: 1px solid rgba(231, 76, 60, 0.3);
        }

        .separator {
          height: 1px;
          background: rgba(52, 152, 219, 0.2);
          margin: 0.5rem 0;
        }

        .info-row {
          display: flex;
          align-items: center;
          gap: 1rem;
          padding: 0.75rem 0;
          border-bottom: 1px solid rgba(52, 152, 219, 0.1);
        }

        .info-row:last-child {
          border-bottom: none;
        }

        .info-icon {
          width: 40px;
          height: 40px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: rgba(52, 152, 219, 0.1);
          border-radius: 8px;
          color: #3498db;
        }

        .info-content {
          flex: 1;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }

        .info-label {
          font-size: 0.9rem;
          color: var(--color-body);
          font-weight: 500;
        }

        .info-value {
          font-size: 1.1rem;
          font-weight: 600;
          color: var(--color-heading);
        }

        .action-buttons {
          display: flex;
          gap: 1rem;
          justify-content: center;
        }

        .action-btn {
          padding: 0.75rem 1.5rem;
          border-radius: 8px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.3s ease;
          border: none;
        }

        .btn-fda {
          background: #3498db;
          color: white;
        }

        .btn-fda:hover {
          background: #2980b9;
        }

        .btn-notice {
          background: rgba(52, 152, 219, 0.1);
          color: #3498db;
          border: 1px solid rgba(52, 152, 219, 0.3);
        }

        .btn-notice:hover {
          background: rgba(52, 152, 219, 0.2);
        }

        .btn-copy {
          background: rgba(39, 174, 96, 0.1);
          color: #27ae60;
          border: 1px solid rgba(39, 174, 96, 0.3);
        }

        .btn-copy:hover {
          background: rgba(39, 174, 96, 0.2);
        }

        .drug-card:hover {
          transform: translateY(-4px);
          box-shadow: 0 12px 24px rgba(52, 152, 219, 0.2);
          border-color: rgba(52, 152, 219, 0.4);
        }

        .drug-icon {
          color: #3498db;
          margin-bottom: 1rem;
        }

        .drug-name {
          font-size: 1.5rem;
          font-weight: 600;
          color: var(--color-heading);
          margin-bottom: 0.5rem;
          text-align: center;
        }

        .drug-substance {
          font-size: 1rem;
          color: #3498db;
          font-weight: 500;
          margin-bottom: 1rem;
          text-align: center;
        }

        .drug-price {
          font-size: 1.5rem;
          font-weight: 700;
          color: #27ae60;
          margin-bottom: 1rem;
        }

        .drug-meta {
          font-size: 0.9rem;
          color: var(--color-body);
          margin-top: 0.5rem;
          text-align: center;
        }

        .back-btn {
          background: transparent;
          border: 1px solid #3498db;
          color: #3498db;
          padding: 0.75rem 1.5rem;
          border-radius: 8px;
          cursor: pointer;
          transition: all 0.3s ease;
          font-family: 'DM Sans', sans-serif;
          font-size: 0.9rem;
        }

        .back-btn:hover {
          background: #3498db;
          color: white;
        }

        .modal-overlay {
          position: fixed;
          inset: 0;
          background: rgba(0, 0, 0, 0.7);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 1000;
          padding: 1rem;
        }

        .modal-content {
          background: var(--bg-main);
          border-radius: 16px;
          max-width: 600px;
          width: 100%;
          max-height: 90vh;
          overflow-y: auto;
          padding: 2rem;
          position: relative;
        }

        .close-btn {
          position: absolute;
          top: 1rem;
          right: 1rem;
          background: transparent;
          border: none;
          font-size: 1.5rem;
          cursor: pointer;
          color: var(--color-body);
          transition: color 0.3s ease;
        }

        .close-btn:hover {
          color: #3498db;
        }

        .detail-section {
          margin-bottom: 1.5rem;
        }

        .detail-label {
          font-size: 0.75rem;
          text-transform: uppercase;
          letter-spacing: 0.1em;
          color: #3498db;
          margin-bottom: 0.5rem;
          font-weight: 600;
        }

        .detail-value {
          font-size: 1rem;
          color: var(--color-heading);
          line-height: 1.6;
        }

        .alternative-card {
          background: rgba(52, 152, 219, 0.05);
          border: 1px solid rgba(52, 152, 219, 0.2);
          border-radius: 12px;
          padding: 1.25rem;
          margin-bottom: 1rem;
          transition: all 0.3s ease;
        }

        .alternative-card:hover {
          background: rgba(52, 152, 219, 0.1);
          border-color: rgba(52, 152, 219, 0.4);
          transform: translateX(4px);
        }

        .prescription-badge {
          display: inline-block;
          padding: 0.25rem 0.75rem;
          border-radius: 20px;
          font-size: 0.75rem;
          font-weight: 600;
          text-transform: uppercase;
        }

        .prescription-yes {
          background: rgba(231, 76, 60, 0.1);
          color: #e74c3c;
          border: 1px solid rgba(231, 76, 60, 0.3);
        }

        .prescription-no {
          background: rgba(39, 174, 96, 0.1);
          color: #27ae60;
          border: 1px solid rgba(39, 174, 96, 0.3);
        }

        .pagination-container {
          display: flex;
          justify-content: center;
          align-items: center;
          gap: 0.5rem;
          margin-top: 2.5rem;
          margin-bottom: 1.5rem;
        }

        .pagination-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 0.5rem 1rem;
          border-radius: 8px;
          font-size: 0.875rem;
          font-weight: 600;
          color: #344054;
          background: #ffffff;
          border: 1px solid #d0d5dd;
          cursor: pointer;
          transition: all 0.2s ease;
          gap: 0.5rem;
        }

        .dark .pagination-btn {
          background: var(--bg-main);
          color: var(--color-heading);
          border: 1px solid var(--admin-card-border, rgba(255, 255, 255, 0.08));
        }

        .pagination-btn:hover:not(:disabled) {
          background: #f9fafb;
          border-color: #d0d5dd;
        }

        .dark .pagination-btn:hover:not(:disabled) {
          background: rgba(255, 255, 255, 0.05);
        }

        .pagination-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .pagination-number {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 2.5rem;
          height: 2.5rem;
          border-radius: 8px;
          font-size: 0.875rem;
          font-weight: 600;
          color: #344054;
          background: transparent;
          border: 1px solid transparent;
          cursor: pointer;
          transition: all 0.2s ease;
        }

        .dark .pagination-number {
          color: var(--color-heading);
        }

        .pagination-number:hover:not(.active) {
          background: #f9fafb;
        }

        .dark .pagination-number:hover:not(.active) {
          background: rgba(255, 255, 255, 0.05);
        }

        .pagination-number.active {
          background: #f2f4f7;
          border-color: #d0d5dd;
          color: #1d2939;
        }

        .dark .pagination-number.active {
          background: rgba(255, 255, 255, 0.1);
          border-color: rgba(255, 255, 255, 0.2);
          color: #ffffff;
        }

        .pagination-ellipsis {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 2.5rem;
          height: 2.5rem;
          font-size: 0.875rem;
          color: #667085;
        }

        .dark .pagination-ellipsis {
          color: var(--color-body);
        }
      `}</style>
      <NavBar/>

      <div className="drug-results-root">
       
        <div className="max-w-6xl mx-auto">
          
          {/* Header */}
          <div className="mb-8">
           
            <button onClick={() => navigate("/")} className="back-btn mb-4">
              ← Retour à l'accueil
            </button>
            <h1 className="text-3xl font-bold mb-2">
              {drug ? drug.Nom : 'Résultats'}
            </h1>
            <p className="text-(--color-body)">
              {query}
            </p>
          </div>

          {/* Loading */}
          {loading && (
            <div className="text-center py-12">
              <div className="inline-block animate-spin rounded-full h-12 w-12 border-4 border-[#3498db] border-t-transparent"></div>
              <p className="mt-4 text-(--color-body)">Recherche en cours...</p>
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4 text-red-500 text-center">
              {error}
            </div>
          )}

          {/* Drug Details */}
          {!loading && !error && drug && (
            <div className="max-w-4xl mx-auto">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
              >
                <MedicalDrugCard 
                  drug={drug} 
                  onClick={() => navigate(`/drug-details?drug=${encodeURIComponent(drug.Nom)}`)}
                />
              </motion.div>

              {/* Alternatives */}
              {alternatives && alternatives.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: 0.2 }}
                >
                  <h3 id="alternatives-title" className="text-2xl font-bold mb-6">Alternatives (Même Substance Active)</h3>
                  <div className="space-y-4">
                    {displayedAlternatives.map((alt, index) => (
                      <motion.div
                        key={`${alt.Nom || "alt"}-${index}`}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.3, delay: 0.1 * index }}
                      >
                        <MedicalDrugCard
                          drug={alt}
                          onClick={() => navigate(`/drug-details?drug=${encodeURIComponent(alt.Nom)}`)}
                        />
                      </motion.div>
                    ))}
                  </div>

                  {/* Pagination Control */}
                  {totalPages > 1 && (
                    <div className="pagination-container">
                      <button
                        title="Précédent"
                        className="pagination-btn"
                        onClick={() => handlePageChange(currentPage - 1)}
                        disabled={currentPage === 1}
                      >
                        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path d="M12.6667 8H3.33334" stroke="currentColor" strokeWidth="1.33333" strokeLinecap="round" strokeLinejoin="round"/>
                          <path d="M8 12.6667L3.33334 8L8 3.33334" stroke="currentColor" strokeWidth="1.33333" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                        Précédent
                      </button>

                      {getPageNumbers().map((page, idx) => {
                        if (page === '...') {
                          return <span key={`ellipsis-${idx}`} className="pagination-ellipsis">...</span>;
                        }
                        return (
                          <button
                            key={`page-${page}`}
                            className={`pagination-number ${currentPage === page ? 'active' : ''}`}
                            onClick={() => handlePageChange(page)}
                          >
                            {page}
                          </button>
                        );
                      })}

                      <button
                        title="Suivant"
                        className="pagination-btn"
                        onClick={() => handlePageChange(currentPage + 1)}
                        disabled={currentPage === totalPages}
                      >
                        Suivant
                        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path d="M3.33334 8H12.6667" stroke="currentColor" strokeWidth="1.33333" strokeLinecap="round" strokeLinejoin="round"/>
                          <path d="M8 3.33334L12.6667 8L8 12.6667" stroke="currentColor" strokeWidth="1.33333" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                      </button>
                    </div>
                  )}
                </motion.div>
              )}
            </div>
          )}

          {/* No Results */}
          {!loading && !error && !drug && (
            <div className="text-center py-12">
              <p className="text-xl text-(--color-body)">
                Aucun médicament trouvé pour "{query}"
              </p>
              <p className="text-(--color-body) mt-2">
                Essayez avec un autre nom de médicament ou substance active
              </p>
            </div>
          )}
        </div>
        
      </div>
      <Footer/>
      
    </>
  );
}
