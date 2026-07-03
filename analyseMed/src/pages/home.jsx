import NavBar from "../components/navbar";
import Footer from "../components/footer";
import { useRef, useState, useEffect } from "react";

export default function Home() {
    const fileInputRef = useRef(null);
    const canvasRef = useRef(null);
    const sectionRef = useRef(null);
    const [dragOver, setDragOver] = useState(false);
    const [files, setFiles] = useState([]);

    /* ── Canvas particle system ── */
    useEffect(() => {
        const canvas = canvasRef.current;
        const section = sectionRef.current;
        if (!canvas || !section) return;

        const ctx = canvas.getContext("2d");
        let animId;
        let particles = [];

        const resize = () => {
            canvas.width = section.offsetWidth;
            canvas.height = section.offsetHeight;
        };
        resize();
        window.addEventListener("resize", resize);

        /* Centre du blob dans la section */
        const getBlobCenter = () => ({
            x: canvas.width / 2,
            y: canvas.height * 0.42,
        });

        const spawn = (onEdge = true) => {
            const { x: bx, y: by } = getBlobCenter();
            const w = canvas.width;
            const h = canvas.height;

            let x, y;
            if (onEdge) {
                // Spawn sur les bords du canvas
                const side = Math.floor(Math.random() * 4);
                switch (side) {
                    case 0: x = Math.random() * w; y = 0; break; // haut
                    case 1: x = Math.random() * w; y = h; break; // bas
                    case 2: x = 0; y = Math.random() * h; break; // gauche
                    case 3: x = w; y = Math.random() * h; break; // droite
                }
            } else {
                // Population initiale : répartie partout
                x = Math.random() * w;
                y = Math.random() * h;
            }

            return {
                x,
                y,
                size: 16 + Math.random() * 20,           // 16–36 px
                speed: 0.4 + Math.random() * 0.8,
                opacity: 0,
            };
        };

        /* Population initiale répartie dans tout le canvas */
        for (let i = 0; i < 30; i++) {
            const p = spawn(false);
            p.opacity = 0.4 + Math.random() * 0.2; // Opacité visible
            particles.push(p);
        }

        const animate = () => {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            const { x: bx, y: by } = getBlobCenter();

            particles = particles.filter((p) => {
                const dx = bx - p.x;
                const dy = by - p.y;
                const dist = Math.sqrt(dx * dx + dy * dy);

                /* Arrive au blob → disparaît */
                if (dist < 40) return false;

                /* Avance vers le blob */
                p.x += (dx / dist) * p.speed;
                p.y += (dy / dist) * p.speed;

                /* Fade-in progressif pour les nouveaux spawns */
                if (p.opacity < 0.6) p.opacity += 0.01;

                /* Fade-out progressif près du blob */
                const fadeStart = 80;
                const alpha = dist < fadeStart
                    ? p.opacity * (dist / fadeStart)
                    : p.opacity;

                /* Dessin avec dégradé radial pour une transparence douce en halo */
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.size / 2, 0, Math.PI * 2);

                const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size / 2);
                grad.addColorStop(0, `rgba(56, 189, 248, ${alpha})`);           // Bleu ciel plus soutenu au centre
                grad.addColorStop(0.3, `rgba(125, 211, 252, ${alpha * 0.6})`);  // Transition douce
                grad.addColorStop(1, `rgba(125, 211, 252, 0)`);                 // Zéro opacité sur les bords

                ctx.fillStyle = grad;
                ctx.fill();

                return true;
            });

            /* Réapprovisionne continuellement */
            while (particles.length < 30) {
                particles.push(spawn(true));
            }

            animId = requestAnimationFrame(animate);
        };

        animate();

        return () => {
            cancelAnimationFrame(animId);
            window.removeEventListener("resize", resize);
        };
    }, []);

    /* ── File handlers ── */
    const handleFiles = (newFiles) => {
        const accepted = Array.from(newFiles).filter(
            (f) => f.type.startsWith("image/") || f.type === "application/pdf"
        );
        setFiles((prev) => [...prev, ...accepted]);
    };

    const handleDrop = (e) => {
        e.preventDefault();
        setDragOver(false);
        handleFiles(e.dataTransfer.files);
    };

    const handleDragOver = (e) => {
        e.preventDefault();
        setDragOver(true);
    };

    const handleDragLeave = () => setDragOver(false);

    const removeFile = (index) => {
        setFiles((prev) => prev.filter((_, i) => i !== index));
    };

    return (
        <div>
            <NavBar />

            {/* Espace vide entre la navbar et la section (inclut la hauteur de la navbar fixée) */}
            <div style={{ height: "140px" }}></div>

            {/* ── Upload Section ── */}
            <section className="upload-section" ref={sectionRef}>

                {/* Canvas particules */}
                <canvas
                    ref={canvasRef}
                    style={{
                        position: "absolute",
                        inset: 0,
                        width: "100%",
                        height: "100%",
                        zIndex: 1,
                        pointerEvents: "none",
                    }}
                />

                {/* Blob drop zone */}
                <div
                    className={`upload-blob ${dragOver ? "blob-active" : ""}`}
                    onDrop={handleDrop}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onClick={() => fileInputRef.current.click()}
                    role="button"
                    aria-label="Zone de dépôt de fichiers"
                    id="drop-zone"
                >
                    <svg className="upload-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="16 16 12 12 8 16" />
                        <line x1="12" y1="12" x2="12" y2="21" />
                        <path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3" />
                    </svg>
                    <p className="blob-title">
                        {dragOver ? "Relâchez ici !" : "Déposez vos fichiers"}
                    </p>
                    <p className="blob-sub">Images (JPG, PNG, WEBP) ou PDF</p>

                    <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*,application/pdf"
                        multiple
                        style={{ display: "none" }}
                        onChange={(e) => handleFiles(e.target.files)}
                        id="file-input"
                    />
                </div>

                {/* Browse button */}
                <button
                    className="browse-btn"
                    onClick={() => fileInputRef.current.click()}
                    id="browse-btn"
                >
                    PARCOURIR LES FICHIERS
                </button>

                {/* Vagues animées (Parallax) */}
                <div className="wave-container" aria-hidden="true">
                    <svg className="waves" xmlns="http://www.w3.org/2000/svg" viewBox="0 24 150 28" preserveAspectRatio="none" shapeRendering="auto">
                        <defs>
                            <path id="gentle-wave" d="M-160 44c30 0 58-18 88-18s58 18 88 18 58-18 88-18 58 18 88 18v44h-352z" />
                        </defs>
                        <g className="parallax">
                            <use href="#gentle-wave" x="48" y="0" fill="rgba(2, 132, 199, 0.2)" />
                            <use href="#gentle-wave" x="48" y="3" fill="rgba(14, 165, 233, 0.4)" />
                            <use href="#gentle-wave" x="48" y="5" fill="rgba(56, 189, 248, 0.6)" />
                            <use href="#gentle-wave" x="48" y="7" fill="rgba(125, 211, 252, 0.8)" />
                        </g>
                    </svg>
                </div>
            </section>

            {/* File list */}
            {files.length > 0 && (
                <section className="file-list-section">
                    <h2 className="file-list-title">Fichiers sélectionnés</h2>
                    <ul className="file-list">
                        {files.map((f, i) => (
                            <li key={i} className="file-item">
                                <span className="file-type-badge">
                                    {f.type === "application/pdf" ? "PDF" : "IMG"}
                                </span>
                                <span className="file-name">{f.name}</span>
                                <span className="file-size">
                                    {(f.size / 1024).toFixed(1)} Ko
                                </span>
                                <button
                                    className="file-remove"
                                    onClick={() => removeFile(i)}
                                    aria-label={`Supprimer ${f.name}`}
                                >
                                    ✕
                                </button>
                            </li>
                        ))}
                    </ul>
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
                    <button type="submit" className="glow-btn">
                        <span>Envoyer le Message</span>
                    </button>
                </form>
            </section>

            {/* Espace vide avant le footer */}
            <div style={{ height: "70px" }}></div>

            <Footer />

            <style>{`
                /* ── Upload Section ── */
                .upload-section {
                    position: relative;
                    min-height: 420px;
                    background: #f0f9ff;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    overflow: hidden;
                    padding: 60px 20px 100px;
                    gap: 0;
                }

                /* Blob drop zone */
                .upload-blob {
                    position: relative;
                    z-index: 2;
                    width: 260px;
                    height: 260px;
                    background: linear-gradient(145deg, #38bdf8, #0ea5e9);
                    border-radius: 60% 40% 55% 45% / 50% 55% 45% 50%;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    gap: 10px;
                    cursor: pointer;
                    color: #fff;
                    text-align: center;
                    padding: 20px;
                    box-shadow: 0 20px 60px rgba(14,165,233,0.4);
                    transition: transform 0.35s ease, box-shadow 0.35s ease, border-radius 0.6s ease;
                    animation: blob-morph 8s ease-in-out infinite;
                    will-change: border-radius, transform;
                    margin-bottom: 0;
                }
                .upload-blob:hover {
                    transform: scale(1.06);
                    box-shadow: 0 28px 70px rgba(14,165,233,0.55);
                }
                .blob-active {
                    transform: scale(1.1) !important;
                    background: linear-gradient(145deg, #7dd3fc, #0284c7) !important;
                    border-radius: 50% !important;
                    box-shadow: 0 0 0 6px rgba(56,189,248,0.3), 0 28px 70px rgba(14,165,233,0.55) !important;
                }

                @keyframes blob-morph {
                    0%   { border-radius: 60% 40% 55% 45% / 50% 55% 45% 50%; }
                    25%  { border-radius: 45% 55% 40% 60% / 55% 45% 55% 45%; }
                    50%  { border-radius: 55% 45% 60% 40% / 45% 60% 40% 55%; }
                    75%  { border-radius: 40% 60% 45% 55% / 60% 40% 60% 40%; }
                    100% { border-radius: 60% 40% 55% 45% / 50% 55% 45% 50%; }
                }

                .upload-icon {
                    width: 44px;
                    height: 44px;
                    stroke: #fff;
                    filter: drop-shadow(0 2px 6px rgba(0,0,0,0.2));
                }

                .blob-title {
                    font-size: 1.15rem;
                    font-weight: 700;
                    margin: 0;
                    letter-spacing: 0.01em;
                    line-height: 1.2;
                }

                .blob-sub {
                    font-size: 0.78rem;
                    opacity: 0.88;
                    margin: 0;
                    line-height: 1.3;
                }

                /* Browse button */
                .browse-btn {
                    position: relative;
                    z-index: 3;
                    margin-top: 36px;
                    padding: 14px 40px;
                    border-radius: 999px;
                    background: #fff;
                    color: #0ea5e9;
                    font-size: 0.85rem;
                    font-weight: 800;
                    letter-spacing: 0.12em;
                    border: none;
                    cursor: pointer;
                    box-shadow: 0 4px 20px rgba(14,165,233,0.18);
                    transition: box-shadow 0.3s ease, transform 0.2s ease, background 0.3s;
                    outline: none;
                }
                .browse-btn:hover {
                    transform: translateY(-2px);
                    box-shadow: 0 8px 30px rgba(14,165,233,0.35);
                    background: #f0f9ff;
                }
                .browse-btn:active {
                    transform: translateY(0);
                }

                /* Parallax Waves styling */
                .wave-container {
                    position: absolute;
                    bottom: 0;
                    left: 0;
                    width: 100%;
                    height: 120px;
                    min-height: 80px;
                    max-height: 150px;
                    z-index: 1;
                    pointer-events: none;
                }
                .waves {
                    position: relative;
                    width: 100%;
                    height: 100%;
                    margin-bottom: -7px; /* Fix for safari/chrome gap */
                }
                .parallax > use {
                    animation: move-forever 45s cubic-bezier(.55,.5,.45,.5) infinite;
                }
                .parallax > use:nth-child(1) {
                    animation-delay: -2s;
                    animation-duration: 14s;
                }
                .parallax > use:nth-child(2) {
                    animation-delay: -3s;
                    animation-duration: 20s;
                }
                .parallax > use:nth-child(3) {
                    animation-delay: -4s;
                    animation-duration: 26s;
                }
                .parallax > use:nth-child(4) {
                    animation-delay: -5s;
                    animation-duration: 40s;
                }
                @keyframes move-forever {
                    0% {
                        transform: translate3d(-90px, 0, 0);
                    }
                    100% {
                        transform: translate3d(85px, 0, 0);
                    }
                }

                /* File list */
                .file-list-section {
                    max-width: 680px;
                    margin: 36px auto;
                    padding: 0 20px;
                }
                .file-list-title {
                    font-size: 1.1rem;
                    font-weight: 700;
                    color: #0369a1;
                    margin-bottom: 14px;
                }
                .file-list {
                    list-style: none;
                    padding: 0;
                    margin: 0;
                    display: flex;
                    flex-direction: column;
                    gap: 10px;
                }
                .file-item {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    background: #fff;
                    border: 1px solid #bae6fd;
                    border-radius: 12px;
                    padding: 12px 16px;
                    box-shadow: 0 2px 10px rgba(14,165,233,0.08);
                    animation: slide-in 0.3s ease;
                }
                @keyframes slide-in {
                    from { opacity: 0; transform: translateY(8px); }
                    to   { opacity: 1; transform: translateY(0); }
                }
                .file-type-badge {
                    padding: 3px 8px;
                    border-radius: 6px;
                    font-size: 0.7rem;
                    font-weight: 800;
                    letter-spacing: 0.05em;
                    background: linear-gradient(135deg, #38bdf8, #0ea5e9);
                    color: #fff;
                    flex-shrink: 0;
                }
                .file-name {
                    flex: 1;
                    font-size: 0.9rem;
                    color: #0c4a6e;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .file-size {
                    font-size: 0.78rem;
                    color: #7dd3fc;
                    flex-shrink: 0;
                }
                .file-remove {
                    background: none;
                    border: none;
                    color: #94a3b8;
                    cursor: pointer;
                    font-size: 0.85rem;
                    padding: 2px 6px;
                    border-radius: 50%;
                    transition: background 0.2s, color 0.2s;
                }
                .file-remove:hover {
                    background: #fee2e2;
                    color: #ef4444;
                }
                /* ── Contact Section ── */
                .contact-section {
                    width: 100%;
                    max-width: 1000px;
                    margin: 40px auto 20px;
                    padding: 0 20px;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                }
                .contact-header {
                    text-align: center;
                    margin-bottom: 30px;
                    max-width: 600px;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                }
                .contact-badge {
                    background: #e0f2fe;
                    color: #0284c7;
                    padding: 4px 12px;
                    border-radius: 999px;
                    font-size: 0.75rem;
                    font-weight: 800;
                    letter-spacing: 0.05em;
                    text-transform: uppercase;
                    margin-bottom: 12px;
                    box-shadow: 0 4px 10px rgba(14, 165, 233, 0.1);
                }
                .contact-header h2 {
                    font-size: 2.2rem;
                    font-weight: 900;
                    margin-bottom: 10px;
                    background: linear-gradient(135deg, #0f172a, #0284c7);
                    -webkit-background-clip: text;
                    -webkit-text-fill-color: transparent;
                    letter-spacing: -0.04em;
                }
                .contact-header p {
                    font-size: 1rem;
                    color: #475569;
                    line-height: 1.4;
                }
                .modern-form {
                    width: 100%;
                    max-width: 760px;
                    background: rgba(255, 255, 255, 0.8);
                    backdrop-filter: blur(20px);
                    -webkit-backdrop-filter: blur(20px);
                    padding: 30px 40px;
                    border-radius: 24px;
                    box-shadow: 0 20px 60px rgba(14, 165, 233, 0.05), 0 1px 3px rgba(0,0,0,0.02);
                    border: 1px solid #ffffff;
                    margin-bottom: 10px;
                }
                .form-row {
                    display: flex;
                    gap: 20px;
                    margin-bottom: 20px;
                }
                @media (max-width: 600px) {
                    .form-row { flex-direction: column; gap: 20px; }
                    .modern-form { padding: 25px 20px; }
                }
                .input-group {
                    position: relative;
                    width: 100%;
                    margin-bottom: 20px;
                }
                .input-group:last-of-type {
                    margin-bottom: 25px;
                }
                .input-group input,
                .input-group textarea {
                    width: 100%;
                    background: #f8fafc;
                    border: 2px solid transparent;
                    border-radius: 12px;
                    padding: 18px 16px 6px;
                    font-size: 0.95rem;
                    color: #0f172a;
                    transition: all 0.3s ease;
                    font-family: inherit;
                    outline: none;
                    box-shadow: inset 0 2px 4px rgba(0,0,0,0.01);
                }
                .input-group input:focus,
                .input-group textarea:focus {
                    background: #ffffff;
                    border-color: #7dd3fc;
                    box-shadow: 0 0 0 4px rgba(56, 189, 248, 0.1), inset 0 2px 4px rgba(0,0,0,0.01);
                }
                .input-group label {
                    position: absolute;
                    top: 14px;
                    left: 16px;
                    font-size: 0.95rem;
                    color: #94a3b8;
                    transition: all 0.3s ease;
                    pointer-events: none;
                    font-weight: 500;
                }
                .input-group input:focus ~ label,
                .input-group input:not(:placeholder-shown) ~ label,
                .input-group textarea:focus ~ label,
                .input-group textarea:not(:placeholder-shown) ~ label {
                    top: 6px;
                    font-size: 0.7rem;
                    color: #0ea5e9;
                    font-weight: 700;
                }
                .input-group textarea {
                    resize: none;
                }
                .glow-btn {
                    width: 100%;
                    padding: 14px;
                    border: none;
                    border-radius: 16px;
                    background: linear-gradient(135deg, #0284c7, #0ea5e9);
                    color: #ffffff;
                    font-size: 1.1rem;
                    font-weight: 700;
                    cursor: pointer;
                    position: relative;
                    overflow: hidden;
                    box-shadow: 0 10px 25px rgba(14,165,233,0.4);
                    transition: transform 0.3s, box-shadow 0.3s;
                }
                .glow-btn:hover {
                    transform: translateY(-3px);
                    box-shadow: 0 15px 35px rgba(14,165,233,0.5);
                }
                .glow-btn::after {
                    content: '';
                    position: absolute;
                    top: 0; left: -100%;
                    width: 50%; height: 100%;
                    background: linear-gradient(to right, transparent, rgba(255,255,255,0.3), transparent);
                    transform: skewX(-20deg);
                    animation: shine 3s infinite;
                }
                @keyframes shine {
                    0% { left: -100%; }
                    20% { left: 200%; }
                    100% { left: 200%; }
                }
            `}</style>
        </div>
    );
}
