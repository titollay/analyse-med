import React, { useState, useRef, useEffect, useCallback } from 'react';
import styled from 'styled-components';
import { useNavigate } from 'react-router-dom';
import Tesseract from 'tesseract.js';
import { getSearchHistory, addSearchHistory, clearSearchHistory } from '../utils/storage';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8787';

// ─── Debounce hook ────────────────────────────────────────────────────────────
function useDebounce(value, delay) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

const Input = () => {
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [history, setHistory] = useState([]);
  const [showImageOptions, setShowImageOptions] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const fileInputRef = useRef(null);
  const wrapperRef = useRef(null);
  const navigate = useNavigate();

  const debouncedQuery = useDebounce(query, 180);

  // Fetch suggestions from /api/drugs/suggestions
  useEffect(() => {
    if (debouncedQuery.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    fetch(`${API_URL}/api/drugs/suggestions?q=${encodeURIComponent(debouncedQuery)}`)
      .then((r) => r.json())
      .then((d) => setSuggestions(d.suggestions || []))
      .catch(() => setSuggestions([]));
  }, [debouncedQuery]);

  // Load history on focus when empty
  const handleInputFocus = () => {
    setHistory(getSearchHistory());
    setShowDropdown(true);
    setActiveIndex(-1);
  };

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    addSearchHistory(q);
    setShowDropdown(false);
    navigate(`/drug-results?q=${encodeURIComponent(q)}`);
  };

  const selectItem = (name) => {
    setQuery(name);
    addSearchHistory(name);
    setShowDropdown(false);
    navigate(`/drug-results?q=${encodeURIComponent(name)}`);
  };

  // Keyboard navigation
  const handleKeyDown = (e) => {
    const items = suggestions.length > 0 ? suggestions : [];
    if (!showDropdown || items.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, items.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, -1));
    } else if (e.key === 'Enter' && activeIndex >= 0) {
      e.preventDefault();
      selectItem(items[activeIndex].name || items[activeIndex]);
    } else if (e.key === 'Escape') {
      setShowDropdown(false);
    }
  };

  /* ── Voice ────────────────────────────────────────────────── */
  const handleMicClick = () => {
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      const rec = new SR();
      rec.lang = 'fr-FR';
      rec.interimResults = false;
      rec.onstart = () => setIsRecording(true);
      rec.onend = () => setIsRecording(false);
      rec.onerror = () => setIsRecording(false);
      rec.onresult = (e) => {
        const t = e.results[0][0].transcript;
        setQuery(t);
        setIsRecording(false);
      };
      rec.start();
    } else {
      alert("La reconnaissance vocale n'est pas supportée par ce navigateur");
    }
  };

  /* ── Camera / File ────────────────────────────────────────── */
  const cleanOCRText = (text) =>
    text.replace(/[^\w\séèàùâêîôûëïöüçÉÈÀÙÂÊÎÔÛËÏÖÜÇ-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .split(' ')
      .filter((w) => w.length > 2)
      .join(' ');

  const processImage = async (file) => {
    setIsProcessing(true);
    setShowImageOptions(false);
    try {
      const result = await Tesseract.recognize(file, 'fra+eng', { logger: () => {} });
      const cleaned = cleanOCRText(result.data.text.trim());
      if (!cleaned || cleaned.length < 3) {
        alert("Impossible d'extraire un texte lisible. Veuillez réessayer.");
        return;
      }
      try {
        const groqRes = await fetch(`${API_URL}/api/drug/extract-name`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ocrText: cleaned }),
        });
        const groqData = await groqRes.json();
        if (groqData.success && groqData.drugName && groqData.drugName !== 'unknown') {
          navigate(`/drug-results?q=${encodeURIComponent(groqData.drugName)}`);
          return;
        }
      } catch {}
      navigate(`/drug-results?q=${encodeURIComponent(cleaned)}`);
    } catch {
      alert("Erreur lors de l'extraction du texte de l'image");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCameraClick = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.capture = 'environment';
    input.onchange = (e) => e.target.files[0] && processImage(e.target.files[0]);
    input.click();
  };

  const handleFileChange = (e) => e.target.files[0] && processImage(e.target.files[0]);

  /* ── Dropdown content ────────────────────────────────────── */
  const showSuggestions = showDropdown && query.trim().length >= 2 && suggestions.length > 0;
  const showHistory = showDropdown && query.trim().length === 0 && history.length > 0;

  return (
    <StyledWrapper ref={wrapperRef}>
      <form onSubmit={handleSubmit} className="search" autoComplete="off">
        <button type="submit" className="search__button">
          <div className="search__icon">
            <svg version="1.1" xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 20 20">
              <title>magnifying-glass</title>
              <path d="M17.545 15.467l-3.779-3.779c0.57-0.935 0.898-2.035 0.898-3.21 0-3.417-2.961-6.377-6.378-6.377s-6.186 2.769-6.186 6.186c0 3.416 2.961 6.377 6.377 6.377 1.137 0 2.2-0.309 3.115-0.844l3.799 3.801c0.372 0.371 0.975 0.371 1.346 0l0.943-0.943c0.371-0.371 0.236-0.84-0.135-1.211zM4.004 8.287c0-2.366 1.917-4.283 4.282-4.283s4.474 2.107 4.474 4.474c0 2.365-1.918 4.283-4.283 4.283s-4.473-2.109-4.473-4.474z" />
            </svg>
          </div>
        </button>

        <input
          type="text"
          className="search__input"
          placeholder="Rechercher un médicament..."
          value={query}
          onChange={(e) => { setQuery(e.target.value); setActiveIndex(-1); }}
          onFocus={handleInputFocus}
          onKeyDown={handleKeyDown}
        />

        {/* Mic */}
        <button type="button" className="mic__button" onClick={handleMicClick}>
          <div className="mic__icon">
            {isRecording ? (
              <div className="recording-indicator"><span className="recording-dot" /></div>
            ) : (
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 83.44 122.88">
                <path d="M45.04,95.45v24.11c0,1.83-1.49,3.32-3.32,3.32c-1.83,0-3.32-1.49-3.32-3.32V95.45c-10.16-0.81-19.32-5.3-26.14-12.12 C4.69,75.77,0,65.34,0,53.87c0-1.83,1.49-3.32,3.32-3.32s3.32,1.49,3.32,3.32c0,9.64,3.95,18.41,10.31,24.77 c6.36,6.36,15.13,10.31,24.77,10.31h0c9.64,0,18.41-3.95,24.77-10.31c6.36-6.36,10.31-15.13,10.31-24.77 c0-1.83,1.49-3.32,3.32-3.32s3.32,1.49,3.32,3.32c0,11.48-4.69,21.91-12.25,29.47C64.36,90.16,55.2,94.64,45.04,95.45L45.04,95.45z M41.94,0c6.38,0,12.18,2.61,16.38,6.81c4.2,4.2,6.81,10,6.81,16.38v30c0,6.38-2.61,12.18-6.81,16.38c-4.2,4.2-10,6.81-16.38,6.81 s-12.18-2.61-16.38-6.81c-4.2-4.2-6.81-10-6.81-16.38v-30c0-6.38,2.61-12.18,6.81-16.38C29.76,2.61,35.56,0,41.94,0L41.94,0z" />
              </svg>
            )}
          </div>
        </button>

        {/* Camera */}
        <button type="button" className="picture__button" onClick={() => setShowImageOptions(!showImageOptions)}>
          <div className="picture__icon">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 122.88 101.28">
              <path d="M28.94,12.53V4.77c0-1.31,0.54-2.51,1.4-3.37C31.2,0.54,32.39,0,33.7,0h55.47c1.31,0,2.51,0.54,3.37,1.4 c0.86,0.86,1.4,2.06,1.4,3.37v7.77h25.23c1.02,0,1.95,0.42,2.62,1.09c0.67,0.67,1.09,1.6,1.09,2.62v15.73v50.94v14.67 c0,1.02-0.42,1.95-1.09,2.62c-0.67,0.67-1.6,1.09-2.62,1.09H3.7c-1.02,0-1.95-0.42-2.62-1.09C0.42,99.52,0,98.6,0,97.58V82.91 V31.97V16.24c0-1.02,0.42-1.95,1.09-2.62c0.67-0.67,1.6-1.09,2.62-1.09H28.94L28.94,12.53z M61.9,32.86 c12.98,0,23.5,10.52,23.5,23.5c0,12.98-10.52,23.5-23.5,23.5c-12.98,0-23.5-10.52-23.5-23.5C38.4,43.38,48.92,32.86,61.9,32.86z" />
            </svg>
          </div>
        </button>

        {/* Processing */}
        {isProcessing && (
          <div className="processing-indicator">
            <span className="spinner" />
            <span className="processing-text">Traitement de l'image...</span>
          </div>
        )}

        {/* Camera options dropdown */}
        {showImageOptions && (
          <div className="image-options">
            <button className="option-button" onClick={handleCameraClick}>
              <span className="option-icon">📷</span>
              <span className="option-text">Prendre une photo</span>
            </button>
            <button className="option-button" onClick={() => { setShowImageOptions(false); fileInputRef.current?.click(); }}>
              <span className="option-icon">📁</span>
              <span className="option-text">Télécharger une image</span>
            </button>
          </div>
        )}

        <input ref={fileInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleFileChange} />
      </form>

      {/* ── Suggestions Dropdown ────────────────────────────── */}
      {(showSuggestions || showHistory) && (
        <div className="suggestions-dropdown">
          {showSuggestions && (
            <>
              <div className="dropdown-header">Suggestions</div>
              {suggestions.map((s, i) => (
                <button
                  key={s.name + i}
                  className={`suggestion-item ${i === activeIndex ? 'active' : ''}`}
                  onMouseDown={() => selectItem(s.name)}
                >
                  <span className="sugg-icon">💊</span>
                  <span className="sugg-info">
                    <span className="sugg-name">{s.name}</span>
                    <span className="sugg-details">
                      {s.substance && <span className="sugg-sub">{s.substance}</span>}
                      {s.dosage && <span className="sugg-dosage">{s.dosage}</span>}
                      {s.presentation && <span className="sugg-presentation">{s.presentation}</span>}
                    </span>
                  </span>
                  {s.price_mad && (
                    <span className="sugg-price">{s.price_mad} DH</span>
                  )}
                </button>
              ))}
            </>
          )}

          {showHistory && (
            <>
              <div className="dropdown-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Recherches récentes</span>
                <button className="clear-history" onMouseDown={() => { clearSearchHistory(); setHistory([]); }}>Effacer</button>
              </div>
              {history.map((h, i) => (
                <button key={h + i} className="suggestion-item" onMouseDown={() => selectItem(h)}>
                  <span className="sugg-icon">🕐</span>
                  <span className="sugg-name">{h}</span>
                </button>
              ))}
            </>
          )}
        </div>
      )}
    </StyledWrapper>
  );
};

const StyledWrapper = styled.div`
  position: relative;

  .search {
    flex: 0 0 90%;
    display: flex;
    align-items: center;
    justify-content: center;
    position: relative;
  }

  .search__input {
    font-family: "Open Sans", sans-serif;
    font-size: 17px;
    color: #333333;
    background-color: #f4f2f2;
    border: none;
    padding: 14px 72px 14px 42px;
    border-radius: 1000px;
    width: 94%;
    margin-left: -34px;
    margin-right: -66px;
    transition: all 0.2s;
  }

  .search__input:focus {
    outline: none;
    width: 100%;
    background-color: #f0eeee;
  }

  .search__input::-webkit-input-placeholder {
    font-size: 12px;
    text-transform: uppercase;
    letter-spacing: 5px;
    font-weight: 500;
    color: #999999;
  }

  .search__button { border: none; background: transparent; z-index: 999; cursor: pointer; }
  .search__button:focus { outline: none; }
  .search__button:active { transform: translateY(2px); }
  .search__icon { height: 20px; width: 20px; fill: #999999; }

  .mic__button { border: none; background: transparent; margin-right: 10px; cursor: pointer; }
  .mic__button:focus { outline: none; }
  .mic__button:active { transform: translateY(2px); }
  .mic__icon { height: 28px; width: 20px; fill: #999999; }
  .mic__icon:hover { fill: #3498db; }
  .mic__icon svg { height: 28px; width: 20px; fill: #999999; }

  .picture__button { border: none; background: transparent; cursor: pointer; }
  .picture__button:focus { outline: none; }
  .picture__button:active { transform: translateY(2px); }
  .picture__icon { height: 16px; width: 20px; fill: #999999; }
  .picture__icon:hover { fill: #3498db; }
  .picture__icon svg { height: 16px; width: 20px; fill: #999999; }

  /* ── Suggestions Dropdown ─────────────────────────────────── */
  .suggestions-dropdown {
    position: absolute;
    top: calc(100% + 8px);
    left: 0;
    right: 0;
    background: white;
    border-radius: 16px;
    box-shadow: 0 8px 32px rgba(0,0,0,0.14);
    z-index: 2000;
    overflow: hidden;
    border: 1px solid #eaecf0;
    animation: fadeSlide 0.15s ease;
  }

  @keyframes fadeSlide {
    from { opacity: 0; transform: translateY(-6px); }
    to   { opacity: 1; transform: translateY(0); }
  }

  .dropdown-header {
    padding: 8px 16px 4px;
    font-size: 0.7rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: #98a2b3;
  }

  .suggestion-item {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 10px 16px;
    background: none;
    border: none;
    cursor: pointer;
    text-align: left;
    transition: background 0.15s;
    font-family: "Open Sans", sans-serif;
  }

  .suggestion-item:hover,
  .suggestion-item.active {
    background: #f5f7ff;
  }

  .sugg-icon { font-size: 16px; flex-shrink: 0; }

  .sugg-info {
    display: flex;
    flex-direction: column;
    gap: 1px;
    flex: 1;
    min-width: 0;
  }

  .sugg-details {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .sugg-name {
    font-size: 0.9rem;
    font-weight: 600;
    color: #1d2939;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .sugg-sub {
    font-size: 0.75rem;
    color: #667085;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .sugg-dosage {
    font-size: 0.72rem;
    color: #3498db;
    background: rgba(52, 152, 219, 0.1);
    padding: 1px 6px;
    border-radius: 4px;
    white-space: nowrap;
  }

  .sugg-presentation {
    font-size: 0.72rem;
    color: #10b981;
    background: rgba(16, 185, 129, 0.1);
    padding: 1px 6px;
    border-radius: 4px;
    white-space: nowrap;
  }

  .sugg-price {
    font-size: 0.82rem;
    font-weight: 700;
    color: #10b981;
    flex-shrink: 0;
    background: #ecfdf5;
    padding: 2px 8px;
    border-radius: 20px;
  }

  .clear-history {
    background: none;
    border: none;
    font-size: 0.72rem;
    color: #3498db;
    cursor: pointer;
    padding: 0;
    font-family: inherit;
  }
  .clear-history:hover { text-decoration: underline; }

  /* ── Image options ──────────────────────────────────────────*/
  .image-options {
    position: absolute;
    right: 10px;
    top: 60px;
    background: white;
    border-radius: 12px;
    box-shadow: 0 4px 20px rgba(0,0,0,0.15);
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    z-index: 1000;
    min-width: 180px;
  }

  .option-button {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 16px;
    border: none;
    background: transparent;
    cursor: pointer;
    border-radius: 8px;
    transition: background 0.2s;
    text-align: left;
  }

  .option-button:hover { background: #f4f2f2; }
  .option-icon { font-size: 20px; }
  .option-text { font-family: "Open Sans", sans-serif; font-size: 14px; color: #333333; }

  /* ── Processing ─────────────────────────────────────────────*/
  .processing-indicator {
    position: absolute;
    right: 10px;
    top: 60px;
    background: white;
    border-radius: 12px;
    box-shadow: 0 4px 20px rgba(0,0,0,0.15);
    padding: 12px 16px;
    display: flex;
    align-items: center;
    gap: 12px;
    z-index: 1000;
    min-width: 180px;
  }

  .spinner {
    width: 20px; height: 20px;
    border: 2px solid #f3f3f3;
    border-top: 2px solid #3498db;
    border-radius: 50%;
    animation: spin 1s linear infinite;
    flex-shrink: 0;
  }

  @keyframes spin { to { transform: rotate(360deg); } }

  .processing-text { font-family: "Open Sans", sans-serif; font-size: 14px; color: #333333; }

  /* ── Recording dot ──────────────────────────────────────────*/
  .recording-indicator { display: flex; align-items: center; justify-content: center; width: 20px; height: 20px; }
  .recording-dot {
    width: 12px; height: 12px;
    background: #ff4444; border-radius: 50%;
    animation: pulse 1.5s ease-in-out infinite;
  }

  @keyframes pulse {
    0%, 100% { opacity: 1; transform: scale(1); }
    50%       { opacity: 0.5; transform: scale(1.2); }
  }
`;

export default Input;
