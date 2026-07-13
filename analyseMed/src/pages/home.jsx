import NavBar from "../components/navbar";
import Footer from "../components/footer";
import { useRef, useState, useEffect, useCallback } from "react";
import { createWorker } from "tesseract.js";

/* ── Helpers ── */
const formatSize = (bytes) =>
    bytes < 1024 * 1024
        ? `${(bytes / 1024).toFixed(1)} Ko`
        : `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;

const LANG_OPTIONS = [
    { value: "fra", label: "Français" },
    { value: "ara", label: "العربية" },
    { value: "eng", label: "English" },
    { value: "fra+eng", label: "Français + English" },
    { value: "ara+fra", label: "عربي + français" },
    { value: "ara+eng", label: "عربي + English" },
];

/* ── Backend API (LOINC parser + Groq) ── */
async function askBackend(ocrText, userQuestion) {
    const response = await fetch("/api/analyze-ocr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ocrText, userQuestion }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(data?.error || `Backend error: ${response.status}`);
    }
    return {
        explanation: data.explanation || "",
        explanationSource: data.explanationSource || "verified",
        parsedCount: Number(data.parsedCount) || 0,
        loincUsed: Boolean(data.loincUsed),
        loincMatchCount: Number(data.loincMatchCount) || 0,
    };
}

/** تحسين الصورة قبل Tesseract (تكبير + تباين) */
async function preprocessImageForOcr(file) {
    if (!file.type.startsWith("image/")) return file;

    const bitmap = await createImageBitmap(file);
    const scale = bitmap.width < 1400 ? 2 : 1;
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width * scale;
    canvas.height = bitmap.height * scale;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
        const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        const boosted = Math.min(255, Math.max(0, (gray - 128) * 1.35 + 128));
        d[i] = d[i + 1] = d[i + 2] = boosted;
    }
    ctx.putImageData(imgData, 0, 0);
    bitmap.close?.();
    return canvas;
}

export default function Home() {
    const fileInputRef = useRef(null);
    const canvasRef    = useRef(null);
    const sectionRef   = useRef(null);
    const resultRef    = useRef(null);

    const [dragOver,     setDragOver]     = useState(false);
    const [files,        setFiles]        = useState([]);
    // cardState[i]: idle | ocr | ai | done | error
    const [cardState,    setCardState]    = useState({});
    const [aiAnswers,    setAiAnswers]    = useState({});
    const [loincStatus,  setLoincStatus]  = useState({});
    const [ocrTexts,     setOcrTexts]     = useState({});
    const [showOcr,      setShowOcr]      = useState({});
    const [aiQuestions,  setAiQuestions]  = useState({});
    const [selectedLang, setSelectedLang] = useState("fra");
    const [copiedIndex,  setCopiedIndex]  = useState(null);
    const [runningAll,   setRunningAll]   = useState(false);

    /* ── Canvas particles ── */
    useEffect(() => {
        const canvas  = canvasRef.current;
        const section = sectionRef.current;
        if (!canvas || !section) return;
        const ctx = canvas.getContext("2d");
        let animId, particles = [];

        const resize = () => {
            canvas.width  = section.offsetWidth;
            canvas.height = section.offsetHeight;
        };
        resize();
        window.addEventListener("resize", resize);

        const getBlobCenter = () => ({ x: canvas.width / 2, y: canvas.height * 0.42 });

        const spawn = (onEdge = true) => {
            const { x: bx, y: by } = getBlobCenter();
            const w = canvas.width, h = canvas.height;
            let x, y;
            if (onEdge) {
                const side = Math.floor(Math.random() * 4);
                if      (side === 0) { x = Math.random() * w; y = 0; }
                else if (side === 1) { x = Math.random() * w; y = h; }
                else if (side === 2) { x = 0;                 y = Math.random() * h; }
                else                 { x = w;                 y = Math.random() * h; }
            } else {
                x = Math.random() * w;
                y = Math.random() * h;
            }
            return { x, y, size: 16 + Math.random() * 20, speed: 0.4 + Math.random() * 0.8, opacity: 0 };
        };

        for (let i = 0; i < 30; i++) {
            const p = spawn(false);
            p.opacity = 0.4 + Math.random() * 0.2;
            particles.push(p);
        }

        const animate = () => {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            const { x: bx, y: by } = getBlobCenter();
            particles = particles.filter((p) => {
                const dx = bx - p.x, dy = by - p.y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist < 40) return false;
                p.x += (dx / dist) * p.speed;
                p.y += (dy / dist) * p.speed;
                if (p.opacity < 0.6) p.opacity += 0.01;
                const alpha = dist < 80 ? p.opacity * (dist / 80) : p.opacity;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.size / 2, 0, Math.PI * 2);
                const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size / 2);
                g.addColorStop(0,   `rgba(56, 189, 248, ${alpha})`);
                g.addColorStop(0.3, `rgba(125, 211, 252, ${alpha * 0.6})`);
                g.addColorStop(1,   `rgba(125, 211, 252, 0)`);
                ctx.fillStyle = g;
                ctx.fill();
                return true;
            });
            while (particles.length < 30) particles.push(spawn(true));
            animId = requestAnimationFrame(animate);
        };
        animate();
        return () => { cancelAnimationFrame(animId); window.removeEventListener("resize", resize); };
    }, []);

    /* ── File handlers ── */
    const handleFiles = (newFiles) => {
        const accepted = Array.from(newFiles).filter(
            (f) => f.type.startsWith("image/") || f.type === "application/pdf"
        );
        setFiles((prev) => [...prev, ...accepted]);
    };

    const removeFile = (index) => {
        setFiles((prev) => prev.filter((_, i) => i !== index));
        setCardState ((prev) => { const n = { ...prev }; delete n[index]; return n; });
        setAiAnswers ((prev) => { const n = { ...prev }; delete n[index]; return n; });
        setLoincStatus((prev) => { const n = { ...prev }; delete n[index]; return n; });
    };

    /* ── Run OCR silently then send to AI ── */
    const runAnalysis = useCallback(async (file, index) => {
        const question = aiQuestions[index]?.trim() || "";

        // Step 1 — OCR
        setCardState((prev) => ({ ...prev, [index]: { phase: "ocr", progress: 0 } }));
        setAiAnswers((prev) => { const n = { ...prev }; delete n[index]; return n; });
        setLoincStatus((prev) => { const n = { ...prev }; delete n[index]; return n; });
        setOcrTexts((prev) => { const n = { ...prev }; delete n[index]; return n; });

        let ocrText = "";
        try {
            const ocrInput = await preprocessImageForOcr(file);
            const worker = await createWorker(selectedLang, 1, {
                logger: (m) => {
                    if (m.status === "recognizing text") {
                        setCardState((prev) => ({
                            ...prev,
                            [index]: { phase: "ocr", progress: Math.round(m.progress * 100) },
                        }));
                    }
                },
            });
            await worker.setParameters({
                tessedit_pageseg_mode: "6",
                preserve_interword_spaces: "1",
            });
            const { data } = await worker.recognize(ocrInput);
            await worker.terminate();
            ocrText = data.text;
            setOcrTexts((prev) => ({ ...prev, [index]: ocrText }));
        } catch (err) {
            setCardState((prev) => ({ ...prev, [index]: { phase: "error" } }));
            setAiAnswers((prev) => ({ ...prev, [index]: "Erreur OCR : " + err.message }));
            return;
        }

        // Step 2 — AI (streaming)
        setCardState((prev) => ({ ...prev, [index]: { phase: "ai", progress: 100 } }));
        setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 200);

        try {
            const result = await askBackend(ocrText, question);
            setAiAnswers((prev) => ({ ...prev, [index]: result.explanation }));
            setLoincStatus((prev) => ({
                ...prev,
                [index]: {
                    used: result.loincUsed,
                    count: result.loincMatchCount,
                    source: result.explanationSource,
                    parsedCount: result.parsedCount,
                },
            }));
            setCardState((prev) => ({ ...prev, [index]: { phase: "done" } }));
        } catch (err) {
            setCardState((prev) => ({ ...prev, [index]: { phase: "error" } }));
            setAiAnswers((prev) => ({ ...prev, [index]: "Erreur IA : " + err.message }));
        }
    }, [selectedLang, aiQuestions]);

    const runAllAnalysis = async () => {
        setRunningAll(true);
        for (let i = 0; i < files.length; i++) await runAnalysis(files[i], i);
        setRunningAll(false);
    };

    /* ── Copy ── */
    const copyText = (text, key) => {
        navigator.clipboard.writeText(text);
        setCopiedIndex(key);
        setTimeout(() => setCopiedIndex(null), 2000);
    };

    /* ── Download ── */
    const downloadText = (text, name) => {
        const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
        const a = Object.assign(document.createElement("a"), {
            href: URL.createObjectURL(blob), download: name,
        });
        a.click();
        URL.revokeObjectURL(a.href);
    };

    const isRunning = (i) => ["ocr","ai"].includes(cardState[i]?.phase);
    const anyRunning = files.some((_, i) => isRunning(i)) || runningAll;

    return (
        <div>
            <NavBar />
            <div style={{ height: "140px" }} />

            {/* ── Upload Section ── */}
            <section className="upload-section" ref={sectionRef}>
                <canvas ref={canvasRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", zIndex: 1, pointerEvents: "none" }} />

                <div
                    className={`upload-blob ${dragOver ? "blob-active" : ""}`}
                    onDrop={(e) => { e.preventDefault(); setDragOver(false); handleFiles(e.dataTransfer.files); }}
                    onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                    onDragLeave={() => setDragOver(false)}
                    onClick={() => fileInputRef.current.click()}
                    role="button" aria-label="Zone de dépôt" id="drop-zone"
                >
                    <svg className="upload-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="16 16 12 12 8 16" />
                        <line x1="12" y1="12" x2="12" y2="21" />
                        <path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3" />
                    </svg>
                    <p className="blob-title">{dragOver ? "Relâchez ici !" : "Déposez vos fichiers"}</p>
                    <p className="blob-sub">Images (JPG, PNG, WEBP) ou PDF</p>
                    <input ref={fileInputRef} type="file" accept="image/*,application/pdf" multiple
                        style={{ display: "none" }} onChange={(e) => handleFiles(e.target.files)} id="file-input" />
                </div>

                <button className="browse-btn" onClick={() => fileInputRef.current.click()} id="browse-btn">
                    PARCOURIR LES FICHIERS
                </button>

                <div className="wave-container" aria-hidden="true">
                    <svg className="waves" xmlns="http://www.w3.org/2000/svg" viewBox="0 24 150 28" preserveAspectRatio="none" shapeRendering="auto">
                        <defs><path id="gentle-wave" d="M-160 44c30 0 58-18 88-18s58 18 88 18 58-18 88-18 58 18 88 18v44h-352z" /></defs>
                        <g className="parallax">
                            <use href="#gentle-wave" x="48" y="0" fill="rgba(2,132,199,0.2)" />
                            <use href="#gentle-wave" x="48" y="3" fill="rgba(14,165,233,0.4)" />
                            <use href="#gentle-wave" x="48" y="5" fill="rgba(56,189,248,0.6)" />
                            <use href="#gentle-wave" x="48" y="7" fill="rgba(125,211,252,0.8)" />
                        </g>
                    </svg>
                </div>
            </section>

            {/* ── OCR + AI Panel ── */}
            {files.length > 0 && (
                <section className="ocr-panel" ref={resultRef}>
                    {/* Header */}
                    <div className="ocr-panel-header">
                        <div className="ocr-header-left">
                            <span className="ocr-badge">OCR + IA</span>
                            <h2 className="ocr-title">Analyse de Documents</h2>
                            <p className="ocr-subtitle">{files.length} fichier{files.length > 1 ? "s" : ""} prêt{files.length > 1 ? "s" : ""}</p>
                        </div>

                        <div className="ocr-controls">
                            <div className="lang-selector-wrap">
                                <svg className="lang-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <circle cx="12" cy="12" r="10" /><line x1="2" y1="12" x2="22" y2="12" />
                                    <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                                </svg>
                                <select id="lang-select" className="lang-select" value={selectedLang} onChange={(e) => setSelectedLang(e.target.value)}>
                                    {LANG_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                                </select>
                            </div>

                            <button className="ocr-run-all-btn" onClick={runAllAnalysis}
                                disabled={anyRunning} id="run-all-ocr-btn">
                                {anyRunning ? (<><span className="spinner" />Traitement…</>) : (
                                    <><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" width="15" height="15">
                                        <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
                                        <polyline points="14 2 14 8 20 8" /><line x1="9" y1="13" x2="15" y2="13" /><line x1="9" y1="17" x2="15" y2="17" />
                                    </svg>Analyser tout</>
                                )}
                            </button>
                        </div>
                    </div>

                    {/* File cards */}
                    <div className="file-cards">
                        {files.map((f, i) => {
                            const state   = cardState[i];
                            const answer  = aiAnswers[i];
                            const loinc   = loincStatus[i];
                            const ocrText = ocrTexts[i];
                            const isImg   = f.type.startsWith("image/");
                            const prevUrl = isImg ? URL.createObjectURL(f) : null;
                            const phase   = state?.phase;

                            return (
                                <div key={i} className="file-card" id={`file-card-${i}`}>

                                    {/* ── Card top ── */}
                                    <div className="file-card-top">
                                        {isImg ? (
                                            <div className="file-thumb-wrap">
                                                <img src={prevUrl} alt={f.name} className="file-thumb" />
                                            </div>
                                        ) : (
                                            <div className="file-pdf-icon">
                                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="30" height="30">
                                                    <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
                                                    <polyline points="14 2 14 8 20 8" /><line x1="9" y1="13" x2="15" y2="13" /><line x1="9" y1="17" x2="15" y2="17" />
                                                </svg>
                                                <span>PDF</span>
                                            </div>
                                        )}

                                        <div className="file-card-info">
                                            <span className="file-badge">{isImg ? "IMG" : "PDF"}</span>
                                            <p className="file-card-name">{f.name}</p>
                                            <p className="file-card-size">{formatSize(f.size)}</p>
                                        </div>

                                        <div className="file-card-actions">
                                            {/* Question input inline */}
                                            <input
                                                className="ai-question-input-inline"
                                                type="text"
                                                placeholder="Question (optionnel)…"
                                                value={aiQuestions[i] || ""}
                                                onChange={(e) => setAiQuestions((prev) => ({ ...prev, [i]: e.target.value }))}
                                                onKeyDown={(e) => e.key === "Enter" && !isRunning(i) && runAnalysis(f, i)}
                                                id={`ai-question-${i}`}
                                                disabled={isRunning(i)}
                                            />
                                            <button className="ocr-run-btn" onClick={() => runAnalysis(f, i)}
                                                disabled={isRunning(i)} id={`run-analyse-btn-${i}`}>
                                                {isRunning(i) ? <span className="spinner sm" />
                                                    : <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" width="14" height="14"><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></svg>}
                                                Analyser
                                            </button>
                                            <button className="file-remove-btn" onClick={() => removeFile(i)} aria-label={`Supprimer ${f.name}`}>✕</button>
                                        </div>
                                    </div>

                                    {/* ── OCR Progress (silent, shown as step indicator) ── */}
                                    {phase === "ocr" && (
                                        <div className="step-progress-wrap">
                                            <div className="step-row">
                                                <div className="step active">
                                                    <span className="spinner sm dark" />
                                                    <span>Extraction du texte… {state.progress}%</span>
                                                </div>
                                                <div className="step-line" />
                                                <div className="step pending">
                                                    <span className="step-dot" />
                                                    <span>Analyse IA</span>
                                                </div>
                                            </div>
                                            <div className="ocr-progress-wrap" style={{marginTop:"10px"}}>
                                                <div className="ocr-progress-bar" style={{ width: `${state.progress}%` }} />
                                            </div>
                                        </div>
                                    )}

                                    {/* ── AI streaming step ── */}
                                    {phase === "ai" && !answer && (
                                        <div className="step-progress-wrap">
                                            <div className="step-row">
                                                <div className="step done-step">
                                                    <span style={{color:"#16a34a",fontWeight:800}}>✓</span>
                                                    <span>Texte extrait</span>
                                                </div>
                                                <div className="step-line active-line" />
                                                <div className="step active">
                                                    <span className="spinner sm dark" />
                                                    <span>Analyse IA…</span>
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {/* ── AI Answer ── */}
                                    {answer && (
                                        <div className="ai-answer-wrap" style={{marginTop:"16px"}}>
                                            <div className="ai-answer-header">
                                                <div className="ai-answer-badge">
                                                    {phase === "ai"
                                                        ? <><span className="pulse-dot" />IA analyse…</>
                                                        : <><span style={{color:"#16a34a"}}>✓</span>&nbsp;
                                                            {loinc?.source === "verified+groq"
                                                                ? "Analyse vérifiée + réponse IA"
                                                                : `Analyse vérifiée (${loinc?.parsedCount || "?"} tests)`}
                                                        </>
                                                    }
                                                    {phase === "done" && loinc != null && (
                                                        <span
                                                            className={`loinc-balloon ${loinc.used ? "loinc-balloon-ok" : "loinc-balloon-fail"}`}
                                                            title={loinc.used
                                                                ? `${loinc.count} correspondance(s) LOINC dans MySQL`
                                                                : "Aucune correspondance LOINC — interprétation locale uniquement"}
                                                        >
                                                            <span className="loinc-balloon-dot" aria-hidden="true" />
                                                            {loinc.used
                                                                ? `LOINC ✓ (${loinc.count})`
                                                                : "LOINC ✗"}
                                                        </span>
                                                    )}
                                                </div>
                                                {phase === "done" && (
                                                    <div style={{display:"flex",gap:"8px"}}>
                                                        <button className="ocr-action-btn"
                                                            onClick={() => copyText(answer, `ai-${i}`)} id={`copy-ai-btn-${i}`}>
                                                            {copiedIndex === `ai-${i}` ? "✓ Copié !" : (
                                                                <><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="13" height="13">
                                                                    <rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                                                                </svg>Copier</>
                                                            )}
                                                        </button>
                                                        <button className="ocr-action-btn"
                                                            onClick={() => downloadText(answer, f.name.replace(/\.[^.]+$/, "") + "_analyse.txt")}
                                                            id={`download-ai-btn-${i}`}>
                                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="13" height="13">
                                                                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
                                                            </svg>.txt
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                            <div className="ai-answer-text">
                                                {answer.split("\n").map((line, li) => (
                                                    <p key={li} className={line.startsWith("**") || line.startsWith("##") || line.startsWith("#") ? "ai-line-heading" : "ai-line"}>
                                                        {line.replace(/\*\*(.*?)\*\*/g, "$1").replace(/^#{1,3}\s/, "")}
                                                    </p>
                                                ))}
                                                {phase === "ai" && <span className="cursor-blink">▍</span>}
                                            </div>
                                            {phase === "done" && ocrText && (
                                                <div className="ocr-debug-wrap">
                                                    <button
                                                        type="button"
                                                        className="ocr-debug-toggle"
                                                        onClick={() => setShowOcr((prev) => ({ ...prev, [i]: !prev[i] }))}
                                                    >
                                                        {showOcr[i] ? "Masquer le texte OCR" : "Voir le texte OCR (Tesseract.js)"}
                                                    </button>
                                                    {showOcr[i] && (
                                                        <pre className="ocr-debug-text">{ocrText}</pre>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* ── Error ── */}
                                    {phase === "error" && (
                                        <div className="ocr-error-wrap">⚠ {answer}</div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </section>
            )}

            {/* ── Contact Section ── */}
            <section className="contact-section">
                <div className="contact-header">
                    <span className="contact-badge">Besoin d'aide ?</span>
                    <h2>Restons en Contact</h2>
                </div>
                <form className="modern-form" onSubmit={(e) => e.preventDefault()}>
                    <div className="form-row">
                        <div className="input-group">
                            <input type="text" id="name" placeholder=" " required />
                            <label htmlFor="name">Votre Nom</label>
                        </div>
                        <div className="input-group">
                            <input type="email" id="email" placeholder=" " required />
                            <label htmlFor="email">Adresse Email</label>
                        </div>
                    </div>
                    <div className="input-group">
                        <textarea id="message" rows="5" placeholder=" " required></textarea>
                        <label htmlFor="message">Comment pouvons-nous vous aider ?</label>
                    </div>
                    <button type="submit" className="glow-btn"><span>Envoyer le Message</span></button>
                </form>
            </section>

            <div style={{ height: "70px" }} />
            <Footer />

            <style>{`
                /* ── Upload Section ── */
                .upload-section {
                    position: relative; min-height: 420px; background: #f0f9ff;
                    display: flex; flex-direction: column; align-items: center;
                    justify-content: center; overflow: hidden; padding: 60px 20px 100px;
                }
                .upload-blob {
                    position: relative; z-index: 2; width: 260px; height: 260px;
                    background: linear-gradient(145deg, #38bdf8, #0ea5e9);
                    border-radius: 60% 40% 55% 45% / 50% 55% 45% 50%;
                    display: flex; flex-direction: column; align-items: center;
                    justify-content: center; gap: 10px; cursor: pointer; color: #fff;
                    text-align: center; padding: 20px;
                    box-shadow: 0 20px 60px rgba(14,165,233,0.4);
                    transition: transform 0.35s, box-shadow 0.35s, border-radius 0.6s;
                    animation: blob-morph 8s ease-in-out infinite;
                }
                .upload-blob:hover { transform: scale(1.06); box-shadow: 0 28px 70px rgba(14,165,233,0.55); }
                .blob-active { transform: scale(1.1) !important; background: linear-gradient(145deg,#7dd3fc,#0284c7) !important; border-radius: 50% !important; box-shadow: 0 0 0 6px rgba(56,189,248,0.3), 0 28px 70px rgba(14,165,233,0.55) !important; }
                @keyframes blob-morph {
                    0%  { border-radius: 60% 40% 55% 45% / 50% 55% 45% 50%; }
                    25% { border-radius: 45% 55% 40% 60% / 55% 45% 55% 45%; }
                    50% { border-radius: 55% 45% 60% 40% / 45% 60% 40% 55%; }
                    75% { border-radius: 40% 60% 45% 55% / 60% 40% 60% 40%; }
                    100%{ border-radius: 60% 40% 55% 45% / 50% 55% 45% 50%; }
                }
                .upload-icon { width: 44px; height: 44px; stroke: #fff; filter: drop-shadow(0 2px 6px rgba(0,0,0,0.2)); }
                .blob-title { font-size: 1.15rem; font-weight: 700; margin: 0; }
                .blob-sub   { font-size: 0.78rem; opacity: 0.88; margin: 0; }
                .browse-btn {
                    position: relative; z-index: 3; margin-top: 36px; padding: 14px 40px;
                    border-radius: 999px; background: #fff; color: #0ea5e9;
                    font-size: 0.85rem; font-weight: 800; letter-spacing: 0.12em;
                    border: none; cursor: pointer; box-shadow: 0 4px 20px rgba(14,165,233,0.18);
                    transition: box-shadow 0.3s, transform 0.2s, background 0.3s; outline: none;
                }
                .browse-btn:hover { transform: translateY(-2px); box-shadow: 0 8px 30px rgba(14,165,233,0.35); background: #f0f9ff; }
                .wave-container { position: absolute; bottom: 0; left: 0; width: 100%; height: 120px; max-height: 150px; z-index: 1; pointer-events: none; }
                .waves { position: relative; width: 100%; height: 100%; margin-bottom: -7px; }
                .parallax > use { animation: move-forever 45s cubic-bezier(.55,.5,.45,.5) infinite; }
                .parallax > use:nth-child(1) { animation-delay:-2s; animation-duration:14s; }
                .parallax > use:nth-child(2) { animation-delay:-3s; animation-duration:20s; }
                .parallax > use:nth-child(3) { animation-delay:-4s; animation-duration:26s; }
                .parallax > use:nth-child(4) { animation-delay:-5s; animation-duration:40s; }
                @keyframes move-forever { 0%{transform:translate3d(-90px,0,0)} 100%{transform:translate3d(85px,0,0)} }

                /* ── OCR Panel ── */
                .ocr-panel { max-width: 860px; margin: 48px auto 20px; padding: 0 20px; }
                .ocr-panel-header { display: flex; align-items: flex-end; justify-content: space-between; flex-wrap: wrap; gap: 16px; margin-bottom: 24px; }
                .ocr-header-left { display: flex; flex-direction: column; gap: 4px; }
                .ocr-badge { display: inline-block; width: fit-content; background: linear-gradient(135deg,#0ea5e9,#38bdf8); color: #fff; padding: 3px 10px; border-radius: 999px; font-size: 0.68rem; font-weight: 900; letter-spacing: 0.1em; }
                .ocr-title { font-size: 1.6rem; font-weight: 900; margin: 0; background: linear-gradient(135deg,#0f172a,#0284c7); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
                .ocr-subtitle { font-size: 0.85rem; color: #64748b; margin: 0; }
                .ocr-controls { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
                .lang-selector-wrap { display: flex; align-items: center; gap: 6px; background: #fff; border: 1.5px solid #bae6fd; border-radius: 12px; padding: 8px 12px; box-shadow: 0 2px 8px rgba(14,165,233,0.08); }
                .lang-icon { width: 16px; height: 16px; stroke: #0ea5e9; }
                .lang-select { border: none; outline: none; background: transparent; font-size: 0.85rem; font-weight: 600; color: #0f172a; cursor: pointer; min-width: 130px; }
                .ocr-run-all-btn { display: flex; align-items: center; gap: 7px; padding: 10px 20px; border-radius: 12px; background: linear-gradient(135deg,#0284c7,#0ea5e9); color: #fff; font-size: 0.85rem; font-weight: 700; border: none; cursor: pointer; box-shadow: 0 4px 16px rgba(14,165,233,0.35); transition: transform 0.2s, opacity 0.2s; }
                .ocr-run-all-btn:hover:not(:disabled) { transform: translateY(-2px); }
                .ocr-run-all-btn:disabled { opacity: 0.65; cursor: not-allowed; }
                .file-cards { display: flex; flex-direction: column; gap: 16px; }
                .file-card { background: #fff; border: 1.5px solid #bae6fd; border-radius: 20px; padding: 20px; box-shadow: 0 4px 20px rgba(14,165,233,0.06); animation: slide-in 0.35s ease; transition: box-shadow 0.2s; }
                .file-card:hover { box-shadow: 0 8px 30px rgba(14,165,233,0.14); }
                @keyframes slide-in { from{opacity:0;transform:translateY(10px)} to{opacity:1;transform:translateY(0)} }
                .file-card-top { display: flex; align-items: center; gap: 14px; }
                .file-thumb-wrap { width: 68px; height: 68px; flex-shrink: 0; border-radius: 12px; overflow: hidden; background: #f0f9ff; box-shadow: 0 2px 8px rgba(14,165,233,0.12); }
                .file-thumb { width: 100%; height: 100%; object-fit: cover; }
                .file-pdf-icon { width: 68px; height: 68px; flex-shrink: 0; background: linear-gradient(135deg,#e0f2fe,#bae6fd); border-radius: 12px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; color: #0284c7; }
                .file-pdf-icon span { font-size: 0.65rem; font-weight: 900; }
                .file-card-info { flex: 1; min-width: 0; }
                .file-badge { display: inline-block; padding: 2px 7px; border-radius: 6px; font-size: 0.65rem; font-weight: 900; background: linear-gradient(135deg,#38bdf8,#0ea5e9); color: #fff; margin-bottom: 4px; }
                .file-card-name { margin: 0; font-size: 0.9rem; font-weight: 600; color: #0c4a6e; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .file-card-size { margin: 2px 0 0; font-size: 0.75rem; color: #7dd3fc; }
                .file-card-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
                .file-card-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; flex-wrap: wrap; justify-content: flex-end; }
                .ai-question-input-inline {
                    padding: 8px 12px; border-radius: 10px;
                    border: 1.5px solid #bae6fd; background: #f0f9ff;
                    font-size: 0.8rem; color: #0f172a; outline: none;
                    font-family: inherit; min-width: 180px; max-width: 260px;
                    transition: border 0.2s, box-shadow 0.2s;
                }
                .ai-question-input-inline:focus { border-color: #38bdf8; box-shadow: 0 0 0 3px rgba(56,189,248,0.12); background:#fff; }
                .ai-question-input-inline::placeholder { color: #94a3b8; }
                .ai-question-input-inline:disabled { opacity: 0.6; }
                .ocr-run-btn { display: flex; align-items: center; gap: 5px; padding: 8px 14px; border-radius: 10px; background: linear-gradient(135deg,#0284c7,#38bdf8); color: #fff; font-size: 0.8rem; font-weight: 700; border: none; cursor: pointer; box-shadow: 0 3px 12px rgba(14,165,233,0.3); transition: transform 0.2s, opacity 0.2s; white-space:nowrap; }
                .ocr-run-btn:hover:not(:disabled) { transform: translateY(-1px); }
                .ocr-run-btn:disabled { opacity: 0.65; cursor: not-allowed; }
                .file-remove-btn { background: none; border: none; color: #94a3b8; cursor: pointer; font-size: 0.85rem; padding: 6px 9px; border-radius: 8px; transition: background 0.2s, color 0.2s; }
                .file-remove-btn:hover { background: #fee2e2; color: #ef4444; }

                /* Step progress */
                .step-progress-wrap { margin-top: 16px; border-top: 1.5px solid #e0f2fe; padding-top: 14px; }
                .step-row { display: flex; align-items: center; gap: 0; }
                .step { display: flex; align-items: center; gap: 6px; font-size: 0.8rem; font-weight: 600; color: #64748b; padding: 0 4px; }
                .step.active { color: #0284c7; }
                .step.done-step { color: #16a34a; }
                .step.pending { color: #94a3b8; }
                .step-line { flex: 1; height: 2px; background: #e0f2fe; margin: 0 8px; min-width: 24px; }
                .step-line.active-line { background: linear-gradient(90deg,#38bdf8,#0ea5e9); }
                .step-dot { width: 8px; height: 8px; border-radius: 50%; background: #cbd5e1; }
                .ocr-progress-wrap { background: #f0f9ff; border-radius: 999px; height: 8px; overflow: hidden; position: relative; }
                .ocr-progress-bar { height: 100%; background: linear-gradient(90deg,#38bdf8,#0284c7); border-radius: 999px; transition: width 0.3s; box-shadow: 0 0 8px rgba(14,165,233,0.4); }
                .ocr-action-btn { display: flex; align-items: center; gap: 5px; padding: 6px 12px; border-radius: 8px; background: #f0f9ff; border: 1.5px solid #bae6fd; color: #0284c7; font-size: 0.78rem; font-weight: 700; cursor: pointer; transition: background 0.2s, transform 0.2s; }
                .ocr-action-btn:hover { background: #e0f2fe; transform: translateY(-1px); }
                .ocr-error-wrap { margin-top: 12px; padding: 10px 14px; background: #fff1f2; border: 1px solid #fecdd3; border-radius: 10px; color: #be123c; font-size: 0.82rem; font-weight: 600; }
                .ocr-debug-wrap { margin-top: 12px; }
                .ocr-debug-toggle { background: #f8fafc; border: 1px solid #e2e8f0; color: #475569; font-size: 0.75rem; font-weight: 600; padding: 6px 10px; border-radius: 8px; cursor: pointer; }
                .ocr-debug-toggle:hover { background: #f1f5f9; }
                .ocr-debug-text { margin-top: 8px; max-height: 180px; overflow: auto; padding: 10px 12px; background: #0f172a; color: #e2e8f0; border-radius: 8px; font-size: 0.72rem; line-height: 1.45; white-space: pre-wrap; word-break: break-word; }

                /* ── AI Section ── */

                /* AI Answer */
                .ai-answer-wrap {
                    background: linear-gradient(135deg,#f0f9ff,#e0f2fe);
                    border-radius: 16px;
                    border: 1.5px solid #bae6fd;
                    overflow: hidden;
                    box-shadow: 0 4px 20px rgba(14,165,233,0.08);
                }
                .ai-answer-header {
                    display: flex; align-items: center; justify-content: space-between;
                    padding: 10px 14px;
                    background: linear-gradient(135deg,#f0f9ff,#e0f2fe);
                    border-bottom: 1px solid #e0f2fe;
                }
                .ai-answer-badge {
                    display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
                    font-size: 0.75rem; font-weight: 800; color: #0284c7;
                }
                .loinc-balloon {
                    display: inline-flex; align-items: center; gap: 6px;
                    padding: 3px 10px; border-radius: 999px;
                    font-size: 0.68rem; font-weight: 800; letter-spacing: 0.02em;
                }
                .loinc-balloon-dot {
                    width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0;
                }
                .loinc-balloon-ok {
                    background: #dcfce7; color: #15803d; border: 1.5px solid #86efac;
                }
                .loinc-balloon-ok .loinc-balloon-dot {
                    background: #22c55e; box-shadow: 0 0 8px rgba(34,197,94,0.7);
                }
                .loinc-balloon-fail {
                    background: #fee2e2; color: #b91c1c; border: 1.5px solid #fca5a5;
                }
                .loinc-balloon-fail .loinc-balloon-dot {
                    background: #ef4444; box-shadow: 0 0 8px rgba(239,68,68,0.7);
                }
                .pulse-dot {
                    display: inline-block; width: 8px; height: 8px;
                    border-radius: 50%; background: #0ea5e9;
                    animation: pulse 1.2s ease-in-out infinite;
                }
                @keyframes pulse { 0%,100%{opacity:1;transform:scale(1)} 50%{opacity:0.5;transform:scale(0.8)} }
                .ai-answer-text {
                    padding: 14px 16px;
                    max-height: 380px;
                    overflow-y: auto;
                    scrollbar-width: thin;
                    scrollbar-color: #bae6fd transparent;
                }
                .ai-answer-text::-webkit-scrollbar { width: 4px; }
                .ai-answer-text::-webkit-scrollbar-thumb { background: #bae6fd; border-radius: 99px; }
                .ai-line { margin: 0 0 6px; font-size: 0.88rem; color: #1e293b; line-height: 1.7; }
                .ai-line-heading { margin: 10px 0 4px; font-size: 0.9rem; font-weight: 800; color: #0284c7; }
                .cursor-blink { display: inline-block; animation: blink 0.8s step-end infinite; color: #0ea5e9; font-weight: 700; }
                @keyframes blink { 0%,100%{opacity:1} 50%{opacity:0} }

                /* Spinner */
                .spinner { display: inline-block; width: 14px; height: 14px; border: 2px solid rgba(255,255,255,0.35); border-top-color: #fff; border-radius: 50%; animation: spin 0.7s linear infinite; }
                .spinner.sm { width: 12px; height: 12px; }
                .spinner.dark { border-color: rgba(2,132,199,0.2); border-top-color: #0284c7; }
                @keyframes spin { to{transform:rotate(360deg)} }
                @media(max-width:600px){
                    .ai-question-input-inline{min-width:120px;max-width:100%;}
                    .file-card-top{flex-wrap:wrap;}
                    .file-card-actions{width:100%;justify-content:flex-start;}
                }

                /* ── Contact ── */
                .contact-section { width: 100%; max-width: 1000px; margin: 40px auto 20px; padding: 0 20px; display: flex; flex-direction: column; align-items: center; }
                .contact-header { text-align: center; margin-bottom: 30px; max-width: 600px; display: flex; flex-direction: column; align-items: center; }
                .contact-badge { background: #e0f2fe; color: #0284c7; padding: 4px 12px; border-radius: 999px; font-size: 0.75rem; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase; margin-bottom: 12px; }
                .contact-header h2 { font-size: 2.2rem; font-weight: 900; margin-bottom: 10px; background: linear-gradient(135deg,#0f172a,#0284c7); -webkit-background-clip: text; -webkit-text-fill-color: transparent; letter-spacing: -0.04em; }
                .modern-form { width: 100%; max-width: 760px; background: rgba(255,255,255,0.8); backdrop-filter: blur(20px); padding: 30px 40px; border-radius: 24px; box-shadow: 0 20px 60px rgba(14,165,233,0.05); border: 1px solid #ffffff; margin-bottom: 10px; }
                .form-row { display: flex; gap: 20px; margin-bottom: 20px; }
                @media(max-width:600px){
                    .form-row{flex-direction:column}
                    .modern-form{padding:25px 20px}
                    .ocr-panel-header{flex-direction:column;align-items:flex-start}
                    .ai-question-row{flex-direction:column}
                    .ai-ask-btn{justify-content:center}
                }
                .input-group { position: relative; width: 100%; margin-bottom: 20px; }
                .input-group:last-of-type { margin-bottom: 25px; }
                .input-group input, .input-group textarea { width: 100%; background: #f8fafc; border: 2px solid transparent; border-radius: 12px; padding: 18px 16px 6px; font-size: 0.95rem; color: #0f172a; transition: all 0.3s; font-family: inherit; outline: none; }
                .input-group input:focus, .input-group textarea:focus { background: #fff; border-color: #7dd3fc; box-shadow: 0 0 0 4px rgba(56,189,248,0.1); }
                .input-group label { position: absolute; top: 14px; left: 16px; font-size: 0.95rem; color: #94a3b8; transition: all 0.3s; pointer-events: none; font-weight: 500; }
                .input-group input:focus ~ label, .input-group input:not(:placeholder-shown) ~ label,
                .input-group textarea:focus ~ label, .input-group textarea:not(:placeholder-shown) ~ label { top: 6px; font-size: 0.7rem; color: #0ea5e9; font-weight: 700; }
                .input-group textarea { resize: none; }
                .glow-btn { width: 100%; padding: 14px; border: none; border-radius: 16px; background: linear-gradient(135deg,#0284c7,#0ea5e9); color: #fff; font-size: 1.1rem; font-weight: 700; cursor: pointer; position: relative; overflow: hidden; box-shadow: 0 10px 25px rgba(14,165,233,0.4); transition: transform 0.3s, box-shadow 0.3s; }
                .glow-btn:hover { transform: translateY(-3px); box-shadow: 0 15px 35px rgba(14,165,233,0.5); }
                .glow-btn::after { content:''; position:absolute; top:0; left:-100%; width:50%; height:100%; background:linear-gradient(to right,transparent,rgba(255,255,255,0.3),transparent); transform:skewX(-20deg); animation:shine 3s infinite; }
                @keyframes shine { 0%{left:-100%} 20%{left:200%} 100%{left:200%} }
            `}</style>
        </div>
    );
}
