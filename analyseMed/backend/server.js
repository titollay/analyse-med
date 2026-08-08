import path from "path";
import { fileURLToPath } from "url";
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import mysql from "mysql2/promise";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import fs from "fs";
import { createDrugRouter } from "./routes/drugRoutes.js";
import { parseLabLines, normalizeLabValue, validateAndNormalize } from "./parseLabLines.js";
import { translateTestNamesForLoinc, findLoincWithTranslation } from "./translateForLoinc.js";
import { enrichLabResult, formatRangeText } from "./interpretLabValue.js";
import { generateExplanation } from "./generateExplanation.js";
import { isValidLabTest } from "./labTypes.js";
import {
  catalogStats,
  loadAnalyseCatalog,
  getAnalyseCatalog,
  groqMatchWithDbCatalog,
} from "./lookupRefRange.js";

// Ø¥Ø¶Ø§ÙØ© logging Ø¥Ù„Ù‰ Ù…Ù„Ù
function logToFile(...args) {
  const message = args.map(a => typeof a === 'object' ? JSON.stringify(a) : a).join(' ') + '\n';
  try {
    fs.appendFileSync('./backend.log', message);
  } catch (e) {
    // ignore file errors
  }
  console.log(...args);
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, ".env") });

const PORT = Number(process.env.PORT || 9000);
const CORS_ORIGIN = process.env.CORS_ORIGIN || "http://localhost:5173";
const JWT_SECRET = process.env.JWT_SECRET || "change-me-in-production";
const JWT_EXPIRES = process.env.JWT_EXPIRES || "7d";

const app = express();
app.use(cors({ origin: "*" }));
app.use(express.json({ limit: "2mb" }));

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
});

// Create drug_details table if it doesn't exist
async function initializeDrugDetailsTable() {
  try {
    // Drop and recreate table with new structure (development only)
    // await pool.query(`DROP TABLE IF EXISTS drug_details`);
    
    await pool.query(`
      CREATE TABLE IF NOT EXISTS drug_details (
        id INT AUTO_INCREMENT PRIMARY KEY,
        brand_name VARCHAR(255) UNIQUE NOT NULL,
        generic_name VARCHAR(255),
        manufacturer VARCHAR(255),
        active_ingredient TEXT,
        indications TEXT,
        adult_dosage TEXT,
        pediatric_dosage TEXT,
        route_of_administration TEXT,
        contraindications TEXT,
        warnings TEXT,
        side_effects_common JSON,
        side_effects_serious JSON,
        drug_interactions TEXT,
        pregnancy TEXT,
        pediatric_use TEXT,
        geriatric_use TEXT,
        clinical_pharmacology TEXT,
        overdosage TEXT,
        storage TEXT,
        forme_pharmaceutique VARCHAR(255),
        date_amm VARCHAR(255),
        statut_autorisation VARCHAR(255),
        etat_commercialisation VARCHAR(255),
        conditions_prescription JSON,
        compositions JSON,
        presentations JSON,
        generiques_info JSON,
        source VARCHAR(50) DEFAULT 'openFDA',
        last_checked DATE DEFAULT CURRENT_DATE,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_brand_name (brand_name),
        INDEX idx_last_checked (last_checked)
      )
    `);
    console.log('drug_details table created with new structure');
  } catch (e) {
    console.error('Error initializing drug_details table:', e);
  }
}

// Initialize table on startup
initializeDrugDetailsTable();

// Clear problematic cache entries on startup (temporary fix for self-healing loop)
async function clearProblematicCache() {
  try {
    await pool.query("DELETE FROM drug_details WHERE brand_name = 'VENTOLINE'");
    console.log('Cleared VENTOLINE cache to trigger fresh fetch');
  } catch (e) {
    console.warn('Could not clear cache:', e.message);
  }
}
clearProblematicCache();

function authMiddleware(req, res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return res.status(401).json({ error: "Non autorisÃ©" });
  const token = header.slice(7);
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: "Token invalide" });
  }
}

/** POST /api/login */
app.post("/api/login", async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).json({ error: "Email et mot de passe requis" });

    const [rows] = await pool.query(
      "SELECT id, email, password AS password_hash, CONCAT(IFNULL(prenom, ''), ' ', IFNULL(nom, '')) AS name, prenom, nom, IFNULL(role, 'user') AS role FROM users WHERE email = ?",
      [email.toLowerCase().trim()]
    );
    const user = rows?.[0];
    if (!user) return res.status(401).json({ error: "Identifiants invalides" });

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) return res.status(401).json({ error: "Identifiants invalides" });

    const token = jwt.sign({ id: user.id, email: user.email, name: user.name, prenom: user.prenom, nom: user.nom, role: user.role }, JWT_SECRET, { expiresIn: JWT_EXPIRES });
    res.json({ access_token: token, user: { id: user.id, email: user.email, name: user.name, prenom: user.prenom, nom: user.nom, role: user.role } });
  } catch (e) {
    res.status(500).json({ error: String(e?.message || e) });
  }
});

/** POST /api/register */
app.post("/api/register", async (req, res) => {
  try {
    const { email, password, name } = req.body || {};
    if (!email || !password || !name) return res.status(400).json({ error: "Tous les champs sont requis" });
    if (password.length < 6) return res.status(400).json({ error: "Mot de passe trop court (min 6 caractÃ¨res)" });

    const [exists] = await pool.query("SELECT id FROM users WHERE email = ?", [email.toLowerCase().trim()]);
    if (exists.length) return res.status(409).json({ error: "Email dÃ©jÃ  utilisÃ©" });

    const hash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      "INSERT INTO users (email, password, prenom, nom) VALUES (?, ?, ?, ?)",
      [email.toLowerCase().trim(), hash, name.trim(), ""]
    );
    const userRole = 'user';
    const token = jwt.sign({ id: result.insertId, email, name, role: userRole }, JWT_SECRET, { expiresIn: JWT_EXPIRES });
    res.status(201).json({ access_token: token, user: { id: result.insertId, email, name, role: userRole } });
  } catch (e) {
    res.status(500).json({ error: String(e?.message || e) });
  }
});

/** GET /api/me */
app.get("/api/me", authMiddleware, async (req, res) => {
  res.json({ user: req.user });
});

const GROQ_API_KEY = process.env.GROQ_API_KEY;
const GROQ_MODEL = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";

function hasArabic(text) {
  return /[\u0600-\u06FF]/.test(text || "");
}

function normalizeQuery(q) {
  return String(q || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);
}

function cfgTable(name, fallback) {
  return process.env[name] || fallback;
}

function cfgCol(name, fallback) {
  return process.env[name] || fallback;
}

function getLoincTableConfig() {
  return {
    common: cfgTable("TABLE_COMMON", "LoincUniversalLabOrdersValueSet"),
    core: cfgTable("TABLE_CORE", "LoincTableCore"),
    arabic: cfgTable("TABLE_ARABIC", "arJO32LinguisticVariant"),
    panels: cfgTable("TABLE_PANELS", "PanelsAndForms"),
  };
}

async function tableExists(tableName) {
  const [rows] = await pool.query(
    `
      SELECT 1
      FROM information_schema.tables
      WHERE table_schema = DATABASE() AND table_name = ?
      LIMIT 1
    `,
    [tableName]
  );
  return rows.length > 0;
}

async function step1_commonFast(q) {
  const table = cfgTable("TABLE_COMMON", "LoincUniversalLabOrdersValueSet");
  const cLoinc = cfgCol("COMMON_COL_LOINC", "LOINC_NUM");
  const cLong = cfgCol("COMMON_COL_LONG", "LONG_COMMON_NAME");
  const cShort = process.env.COMMON_COL_SHORT || null;

  const like = `%${q}%`;

  // Ø¬Ø¯ÙˆÙ„ Common Ø¹Ù†Ø¯Ùƒ ØºØ§Ù„Ø¨Ø§Ù‹ Ø¨Ø¯ÙˆÙ† SHORTNAME (LOINC_NUM + LONG_COMMON_NAME ÙÙ‚Ø·)
  if (cShort) {
    const [rows] = await pool.query(
      `
        SELECT ${cLoinc} AS loinc_num, ${cLong} AS long_common_name, ${cShort} AS short_name
        FROM ${table}
        WHERE ${cShort} = ? OR ${cLong} LIKE ? OR ${cLoinc} = ?
        LIMIT 1
      `,
      [q, like, q]
    );
    return rows?.[0] ? { ...rows[0], source: "Common" } : null;
  }

  const [rows] = await pool.query(
    `
      SELECT ${cLoinc} AS loinc_num, ${cLong} AS long_common_name, NULL AS short_name
      FROM ${table}
      WHERE ${cLong} LIKE ? OR ${cLoinc} = ?
      LIMIT 1
    `,
    [like, q]
  );
  return rows?.[0] ? { ...rows[0], source: "Common" } : null;
}

async function step2_core(q) {
  const table = cfgTable("TABLE_CORE", "LoincTableCore");
  const cLoinc = cfgCol("CORE_COL_LOINC", "LOINC_NUM");
  const cLong = cfgCol("CORE_COL_LONG", "LONG_COMMON_NAME");
  const cShort = cfgCol("CORE_COL_SHORT", "SHORTNAME");

  const like = `%${q}%`;
  const [rows] = await pool.query(
    `
      SELECT ${cLoinc} AS loinc_num, ${cLong} AS long_common_name, ${cShort} AS short_name
      FROM ${table}
      WHERE ${cShort} = ? OR ${cLong} LIKE ? OR ${cLoinc} = ?
      LIMIT 1
    `,
    [q, like, q]
  );
  return rows?.[0] ? { ...rows[0], source: "Core" } : null;
}

async function step3_arabic(q) {
  const table = cfgTable("TABLE_ARABIC", "arJO32LinguisticVariant");
  const cLoinc = cfgCol("AR_COL_LOINC", "LOINC_NUM");
  const cDisplay = cfgCol("AR_COL_DISPLAY", "LinguisticVariantDisplayName");
  const cExtra = process.env.AR_COL_EXTRA;
  const useFulltext = String(process.env.ARABIC_USE_FULLTEXT || "0") === "1";

  let rows;
  if (useFulltext) {
    [rows] = await pool.query(
      `
        SELECT ${cLoinc} AS loinc_num, ${cDisplay} AS long_common_name
        FROM ${table}
        WHERE MATCH(${cDisplay}) AGAINST(? IN NATURAL LANGUAGE MODE)
        LIMIT 1
      `,
      [q]
    );
  } else {
    const like = `%${q}%`;
    const extraClause = cExtra ? ` OR ${cExtra} LIKE ?` : "";
    const params = cExtra ? [like, like] : [like];
    [rows] = await pool.query(
      `
        SELECT ${cLoinc} AS loinc_num, ${cDisplay} AS long_common_name
        FROM ${table}
        WHERE ${cDisplay} LIKE ?${extraClause}
        LIMIT 1
      `,
      params
    );
  }

  return rows?.[0] ? { ...rows[0], source: "Arabic_Variant" } : null;
}

async function step4_expandPanel(parentLoinc) {
  const table = cfgTable("TABLE_PANELS", "PanelsAndForms");
  const cParent = cfgCol("PANELS_COL_PARENT", "ParentLOINC");
  const cChild = cfgCol("PANELS_COL_CHILD", "ChildLOINC");
  const cChildName = cfgCol("PANELS_COL_CHILD_NAME", "DisplayName");
  const cSeq = cfgCol("PANELS_COL_SEQ", "Sequence");

  const [rows] = await pool.query(
    `
      SELECT ${cChild} AS child_loinc, ${cChildName} AS display_name_for_form
      FROM ${table}
      WHERE ${cParent} = ? AND ${cChild} <> ${cParent}
      ORDER BY ${cSeq} ASC
      LIMIT 200
    `,
    [parentLoinc]
  );
  return Array.isArray(rows) ? rows : [];
}

/**
 * ØªÙ†ÙÙŠØ° Ø®Ø·Ø© Ø§Ù„Ø¨Ø­Ø« Ø§Ù„Ø±Ø¨Ø§Ø¹ÙŠØ©:
 * 1) Common fast filter
 * 2) Core big table
 * 3) Arabic variants (if Arabic or previous failed)
 */
async function findLoincCodeSequential(extractedText) {
  const q = normalizeQuery(extractedText);
  if (!q) return null;

  const common = await step1_commonFast(q);
  if (common) return common;

  const core = await step2_core(q);
  if (core) return core;

  if (hasArabic(q)) {
    const ar = await step3_arabic(q);
    if (ar) return ar;
  } else {
    // fallback to Arabic if English failed completely (your rule)
    const ar = await step3_arabic(q);
    if (ar) return ar;
  }

  return null;
}

async function groqChat({ system, user, messages }) {
  if (!GROQ_API_KEY) throw new Error("Missing GROQ_API_KEY on backend");

  // Ø¥Ø°Ø§ ØªÙ… ØªÙ…Ø±ÙŠØ± messages Ù…Ø¨Ø§Ø´Ø±Ø©ØŒ Ø§Ø³ØªØ®Ø¯Ù…Ù‡Ø§
  let finalMessages = messages;
  
  // ÙˆØ¥Ù„Ø§ØŒ Ø£Ù†Ø´Ø¦ messages Ù…Ù† system Ùˆ user
  if (!finalMessages) {
    finalMessages = [
      ...(system ? [{ role: "system", content: system }] : []),
      { role: "user", content: user },
    ];
  }

  const resp = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      messages: finalMessages,
      temperature: 0.3,
      max_tokens: 1024,
    }),
  });

  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    throw new Error(`Groq API error: ${resp.status} ${text}`);
  }

  const json = await resp.json();
  return json?.choices?.[0]?.message?.content || "";
}

// --- Layered Drug Service Router ---
app.use("/api/drugs", createDrugRouter({ pool, groqChat }));

/**
 * ØªØµÙÙŠØ© ÙˆØ¥Ø²Ø§Ù„Ø© Ø§Ù„Ù†ØªØ§Ø¦Ø¬ Ø§Ù„Ù…ÙƒØ±Ø±Ø© Ù„Ø£Ø³Ø·Ø± "Soit" ÙÙŠ Ø§Ù„ØªØ­Ø§Ù„ÙŠÙ„ Ø§Ù„ØªÙØµÙŠÙ„ÙŠØ© (ÙƒØ§Ù„Ù…Ø­ØªÙˆÙŠØ§Øª Ø§Ù„Ù…Ø¦ÙˆÙŠØ© Ù…Ù‚Ø§Ø¨Ù„ Ø§Ù„Ø£Ø¹Ø¯Ø§Ø¯ Ø§Ù„Ù…Ø·Ù„Ù‚Ø©).
 * Ø¹Ù†Ø¯ ÙˆØ¬ÙˆØ¯ Ù†Ø³Ø¨ Ù…Ø¦ÙˆÙŠØ© 50% Ù…Ø¹ Ù‚ÙŠÙ…Ø© Ù…Ø·Ù„Ù‚Ø© Soit: 3240/mm3 ÙŠÙ†Ø¨ØºÙŠ Ø§Ø®ØªÙŠØ§Ø± Ù†ØªÙŠØ¬Ø© ÙˆØ§Ø­Ø¯Ø© ÙÙ‚Ø· (Ø§Ù„Ù†Ø³Ø¨Ø© Ø§Ù„Ù…Ø¦ÙˆÙŠØ© %).
 */
function filterSoitDuplicates(lines) {
  if (!Array.isArray(lines) || lines.length === 0) return lines;

  // 1. Ø§Ø³ØªØ¨Ø¹Ø§Ø¯ Ø§Ù„Ø³Ø¬Ù„Ø§Øª Ø§Ù„Ù‚Ù…Ø§Ù…Ø© Ø§Ù„ØªÙŠ Ø§Ø³Ù…Ù‡Ø§ ÙŠØ¨Ø¯Ø£ Ø¨Ù€ Soit Ø£Ùˆ Soit :
  let filtered = lines.filter((item) => {
    const name = String(item.testName || "").trim();
    if (/^soit\b/i.test(name)) return false;
    return true;
  });

  // 2. ØªÙ†Ø¸ÙŠÙ Ø§Ù„Ù„Ø§Ø­Ù‚Ø© Soit : Ù…Ù† Ø£Ø³Ù…Ø§Ø¡ Ø§Ù„ØªØ­Ø§Ù„ÙŠÙ„ Ø¥Ù† ÙˆØ¬Ø¯Øª
  filtered = filtered.map((item) => {
    let name = String(item.testName || "").replace(/\s*soit\s*:?.*$/i, "").trim();
    return { ...item, testName: name };
  });

  // 3. ØªØ¬Ù…ÙŠØ¹ ÙˆÙ…Ø·Ø§Ø¨Ù‚Ø© Ø§Ù„Ù†ØªØ§Ø¦Ø¬ Ø§Ù„Ù…ÙƒØ±Ø±Ø© Ù„Ù†ÙØ³ Ø§Ù„ØªØ­Ù„ÙŠÙ„ (Ù…Ø«Ù„ N. Neutrophiles % Ù…Ù‚Ø§Ø¨Ù„ N. Neutrophiles /mm3)
  const grouped = new Map();
  for (const item of filtered) {
    const baseKey = item.testName
      .toLowerCase()
      .replace(/[\(\)#%]/g, "")
      .trim();

    if (!grouped.has(baseKey)) {
      grouped.set(baseKey, [item]);
    } else {
      grouped.get(baseKey).push(item);
    }
  }

  const result = [];
  for (const [_, items] of grouped.entries()) {
    if (items.length === 1) {
      result.push(items[0]);
    } else {
      // ØªÙØ¶ÙŠÙ„ Ø§Ù„Ù†ØªÙŠØ¬Ø© Ø¨Ø§Ù„Ù†ÙŠØ© Ø§Ù„Ù…Ø¦ÙˆÙŠØ© % Ø¯Ø§Ø¦Ù…Ø§Ù‹ Ø¹Ù†Ø¯ ÙˆØ¬ÙˆØ¯ Ø§Ù„Ø®ÙŠØ§Ø±ÙŠÙ† (Soit)
      const pctItem = items.find((it) => String(it.unit).includes("%"));
      if (pctItem) {
        result.push(pctItem);
      } else {
        result.push(items[0]);
      }
    }
  }

  return result;
}

/** Ø§Ø³ØªØ®Ø±Ø§Ø¬ Ø£Ø³Ù…Ø§Ø¡ Ø§Ù„ØªØ­Ø§Ù„ÙŠÙ„ ÙˆØªØµØ­ÙŠØ­ Ø£ÙŠ Ø®Ù„Ø· ÙÙŠ Ø§Ù„Ø£Ø±Ù‚Ø§Ù… Ù…Ù† OCR Ø¹Ø¨Ø± Groq AI */
async function groqExtractLabTests(ocrText, initialTests = []) {
  if (!ocrText || ocrText.trim().length === 0) return [];
  
  const initialSummary = Array.isArray(initialTests) && initialTests.length > 0
    ? `\nInitial OCR Layout Extractions:\n${JSON.stringify(initialTests.map(t => ({
        name: t.testName || t.name || "",
        value: t.value || "",
        unit: t.unit || "",
        reference: t.reference || t.reference_range || ""
      })), null, 2)}`
    : "";

  const promptUser = `You are a world-class medical laboratory data analyst specializing in French and international lab reports.
Extract all laboratory test parameters from the raw OCR text below into structured JSON.

CRITICAL INSTRUCTIONS FOR COLUMN & SHIFTED OCR TEXT & 'SOIT' LINES:
1. DIFFERENTIAL COUNTS WITH 'SOIT': When a lab report line contains BOTH a percentage (%) and an absolute count (/mm3 or 10^3/ÂµL) connected by "Soit" (e.g., "Poly.Neutrophiles 50% Soit : 3240/mm3" or "Lymphocytes 27% Soit : 1760/mm3"), extract ONLY ONE single test entry using the PERCENTAGE (%) value (e.g. testName: "PolynuclÃ©aires Neutrophiles", value: "50", unit: "%"). NEVER extract a second entry for "Soit". Always pick the percentage result to avoid duplicate analysis entries!
2. In tilted or multi-column OCR text, numeric result values (and units like /mm3, g/100ml, %, pg, g/dl, mm) might appear listed BEFORE or AFTER their corresponding test name.
3. Use medical domain logic and unit matching to pair each test name with its TRUE result value:
   - HÃ©maties / Erythrocytes (RBC): count in millions or /mm3 (e.g. 5 510 000 /mm3 or 5.51).
   - Leucocytes (WBC): count in thousands or /mm3 (e.g. 6 560 /mm3).
   - Plaquettes (Platelets): count in hundred thousands or /mm3 (e.g. 337 000 /mm3).
   - HÃ©moglobine (Hb): g/100ml or g/dL (e.g. 9.7 g/100ml).
   - HÃ©matocrite (Hct): percentage % (e.g. 32.3%).
   - V.G.M. (MCV): fL or Âµm3 (e.g. 58.6).
   - T.G.M.H. (MCH): pg (e.g. 17.6 pg).
   - C.C.M.H. (MCHC): g/dl or % (e.g. 30.0 g/dl).
   - PolynuclÃ©aires Neutrophiles / Eosinophiles / Basophiles, Lymphocytes, Monocytes: extract ONLY percentage % when 'Soit' is present.
   - Vitesse de sÃ©dimentation (VS 1Ã¨re heure, 2Ã¨me heure): mm (e.g. 20 mm, 43 mm).
4. Do NOT swap values between adjacent rows or adjacent tests.

${initialSummary}

RAW OCR TEXT:
"""
${String(ocrText).slice(0, 6000)}
"""

Return ONLY a valid JSON array of objects with keys "testName", "value", "unit", "reference". No markdown, no commentary.
Example output format:
[
  {"testName": "HÃ©maties", "value": "5510000", "unit": "/mm3", "reference": "4.2 - 5.8"},
  {"testName": "Leucocytes", "value": "6560", "unit": "/mm3", "reference": "4000 - 10000"},
  {"testName": "Plaquettes", "value": "337000", "unit": "/mm3", "reference": "150000 - 400000"}
]`;

  try {
    const raw = await groqChat({
      system: "You are an expert AI parser for medical lab reports. Extract exact test names and matching values into valid JSON.",
      user: promptUser,
    });

    const start = raw.indexOf("[");
    const end = raw.lastIndexOf("]");
    if (start === -1 || end === -1) return [];
    
    const arr = JSON.parse(raw.slice(start, end + 1));
    if (!Array.isArray(arr)) return [];

    return arr
      .map((x) => {
        const testName = String(x.testName || x.name || "").trim();
        const value = normalizeLabValue(testName, String(x.value ?? "").trim());
        const unit = String(x.unit || "").trim();
        const reference = String(x.reference || x.ref || "").trim();
        return {
          testName,
          value,
          unit,
          reference,
          rawLine: `${testName} ${value} ${unit} ${reference}`.trim(),
          ocrLine: `${testName} ${value} ${unit} ${reference}`.trim(),
          source: "paddle-ocr+groq-ai",
        };
      })
      .filter((x) => x.testName.length >= 2);
  } catch (err) {
    console.warn("Groq lab extraction fallback error:", err?.message || err);
    return [];
  }
}

/** Ø§Ø³ØªØ®Ø±Ø§Ø¬ Ø§Ù„ØªØ­Ø§Ù„ÙŠÙ„ Ù…Ø¨Ø§Ø´Ø±Ø© Ù…Ù† Ø§Ù„ØµÙˆØ±Ø© Ø¨Ø§Ø³ØªØ®Ø¯Ø§Ù… Groq Vision API (Multimodal AI) */
async function groqExtractLabTestsFromImage(imageBase64) {
  if (!process.env.GROQ_API_KEY || !imageBase64) return [];

  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${process.env.GROQ_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "llama-3.2-11b-vision-preview",
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: `You are an expert multimodal medical AI. Read this medical laboratory report image directly.
Extract every laboratory test result cleanly into structured data array of JSON objects with testName, value, unit, reference.
CRITICAL: If a differential test has both a percentage (%) and an absolute count connected by 'Soit:' (e.g. Poly.Neutrophiles 50% Soit : 3240/mm3), extract ONLY the percentage result (50 %) as a single entry. Never create duplicate entries for 'Soit'.`
              },
              {
                type: "image_url",
                image_url: {
                  url: `data:image/jpeg;base64,${imageBase64}`
                }
              }
            ]
          }
        ],
        temperature: 0.1,
        max_tokens: 2000
      })
    });

    if (!response.ok) {
      // Catch decommissioned model or 400 error gracefully without crashing
      const errText = await response.text();
      console.warn("Groq Vision API returned non-OK status:", response.status, errText.slice(0, 200));
      return [];
    }

    const data = await response.json();
    const raw = data?.choices?.[0]?.message?.content || "";
    
    const start = raw.indexOf("[");
    const end = raw.lastIndexOf("]");
    if (start === -1 || end === -1) return [];

    const arr = JSON.parse(raw.slice(start, end + 1));
    if (!Array.isArray(arr)) return [];

    return arr
      .map((x) => {
        const testName = String(x.testName || x.name || "").trim();
        const value = normalizeLabValue(testName, String(x.value ?? "").trim());
        const unit = String(x.unit || "").trim();
        const reference = String(x.reference || x.ref || "").trim();
        return {
          testName,
          value,
          unit,
          reference,
          rawLine: `${testName} ${value} ${unit} ${reference}`.trim(),
          ocrLine: `${testName} ${value} ${unit} ${reference}`.trim(),
          source: "groq-multimodal-vision",
        };
      })
      .filter((x) => x.testName.length >= 2);
  } catch (err) {
    console.warn("Groq Vision API failed (falling back to hybrid OCR):", err?.message || err);
    return [];
  }
}

async function buildLoincAnalyses(parsedLines, { patientSex = null } = {}) {
  const catalog = getAnalyseCatalog();
  let aiDbMapping = {};
  if (GROQ_API_KEY && catalog && catalog.length > 0 && parsedLines && parsedLines.length > 0) {
    try {
      console.log('Matching lab tests with database (donnees_analyse) using Groq AI...');
      aiDbMapping = await groqMatchWithDbCatalog(parsedLines, catalog, groqChat);
    } catch (e) {
      console.warn('Groq DB catalog matching warning:', e?.message || e);
    }
  }

  const names = parsedLines.slice(0, 20).map((l) => l.testName);
  const translations = await translateTestNamesForLoinc(names, groqChat);
  const analyses = [];

  for (const line of parsedLines.slice(0, 20)) {
    const matchedDbId = aiDbMapping[line.testName];
    const loincResult = await findLoincWithTranslation(
      line.testName,
      findLoincCodeSequential,
      groqChat,
      translations[line.testName]
    );
    const match = loincResult.match;
    const panelChildren = match ? await step4_expandPanel(match.loinc_num) : [];
    const enriched = enrichLabResult(
      {
        ...line,
        englishName: translations[line.testName] || line.testName,
        match,
        panelChildren,
        loincSearch: {
          originalQuery: loincResult.originalQuery,
          englishQuery: loincResult.englishQuery,
          searchedWith: loincResult.searchedWith,
          translated: loincResult.translated,
        },
      },
      { sex: patientSex, dbMatchId: matchedDbId },
    );
    if (enriched) analyses.push(enriched);
  }
  return analyses;
}

app.get("/api/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e?.message || e) });
  }
});

/** ÙŠØªØ­Ù‚Ù‚ Ù…Ù† ÙˆØ¬ÙˆØ¯ Ø¬Ø¯Ø§ÙˆÙ„ LOINC + Ø¬Ø¯Ø§ÙˆÙ„ Ø§Ù„ØªØ­Ø§Ù„ÙŠÙ„ Ø§Ù„Ù…Ø±Ø¬Ø¹ÙŠØ© */
app.get("/api/db-check", async (_req, res) => {
  try {
    const tables = getLoincTableConfig();
    const checks = {};

    for (const [key, name] of Object.entries(tables)) {
      checks[key] = { table: name, exists: await tableExists(name) };
    }

    for (const name of ["categories", "types_analyse", "donnees_analyse"]) {
      checks[name] = { table: name, exists: await tableExists(name) };
    }

    const stats = catalogStats();
    const allOk = Object.values(checks).every((c) => c.exists);
    res.json({
      ok: allOk,
      database: process.env.DB_NAME,
      tables: checks,
      analyseCatalog: stats,
      hint: allOk
        ? "ÙƒÙ„ Ø§Ù„Ø¬Ø¯Ø§ÙˆÙ„ Ù…ÙˆØ¬ÙˆØ¯Ø© â€” Ø¬Ø§Ù‡Ø² Ù„Ù„Ø¨Ø­Ø« ÙˆØ§Ù„ØªÙ‚ÙŠÙŠÙ… Ø¨Ø§Ù„Ù…Ø±Ø§Ø¬Ø¹."
        : "Ø¨Ø¹Ø¶ Ø§Ù„Ø¬Ø¯Ø§ÙˆÙ„ ØºÙŠØ± Ù…ÙˆØ¬ÙˆØ¯Ø© Ø£Ùˆ Ø§Ù„Ø§Ø³Ù… Ù…Ø®ØªÙ„Ù. Ø¹Ø¯Ù‘Ù„ TABLE_* ÙÙŠ backend/.env",
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e?.message || e) });
  }
});

/** POST /api/auth/login */
app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).json({ error: "Email et mot de passe requis" });

    const [rows] = await pool.query(
      "SELECT id, email, password AS password_hash, CONCAT(IFNULL(prenom, ''), ' ', IFNULL(nom, '')) AS name, prenom, nom, IFNULL(role, 'user') AS role FROM users WHERE email = ?",
      [email.toLowerCase().trim()]
    );
    const user = rows?.[0];
    if (!user) return res.status(401).json({ error: "Identifiants invalides" });

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) return res.status(401).json({ error: "Identifiants invalides" });

    const token = jwt.sign({ id: user.id, email: user.email, name: user.name, prenom: user.prenom, nom: user.nom, role: user.role }, JWT_SECRET, { expiresIn: JWT_EXPIRES });
    res.json({ access_token: token, user: { id: user.id, email: user.email, name: user.name, prenom: user.prenom, nom: user.nom, role: user.role } });
  } catch (e) {
    res.status(500).json({ error: String(e?.message || e) });
  }
});

/** POST /api/auth/register */
app.post("/api/auth/register", async (req, res) => {
  try {
    const { email, password, name } = req.body || {};
    if (!email || !password || !name) return res.status(400).json({ error: "Tous les champs sont requis" });
    if (password.length < 6) return res.status(400).json({ error: "Mot de passe trop court (min 6 caractÃ¨res)" });

    const [exists] = await pool.query("SELECT id FROM users WHERE email = ?", [email.toLowerCase().trim()]);
    if (exists.length) return res.status(409).json({ error: "Email dÃ©jÃ  utilisÃ©" });

    const hash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      "INSERT INTO users (email, password, prenom, nom) VALUES (?, ?, ?, ?)",
      [email.toLowerCase().trim(), hash, name.trim(), ""]
    );
    const userRole = 'user';
    const token = jwt.sign({ id: result.insertId, email, name, role: userRole }, JWT_SECRET, { expiresIn: JWT_EXPIRES });
    res.status(201).json({ access_token: token, user: { id: result.insertId, email, name, role: userRole } });
  } catch (e) {
    res.status(500).json({ error: String(e?.message || e) });
  }
});

/** GET /api/auth/me */
app.get("/api/auth/me", authMiddleware, async (req, res) => {
  res.json({ user: req.user });
});

/**
 * 1) Input: { query: "HbA1c" }
 * 2) Output: match + (optional) expanded panel children
 */
app.post("/api/loinc/match", async (req, res) => {
  try {
    const query = normalizeQuery(req.body?.query);
    if (!query) return res.status(400).json({ error: "query is required" });

    const useTranslate = req.body?.translate !== false;
    let match, meta = {};

    if (useTranslate) {
      const result = await findLoincWithTranslation(query, findLoincCodeSequential, groqChat);
      match = result.match;
      meta = {
        originalQuery: result.originalQuery,
        englishQuery: result.englishQuery,
        searchedWith: result.searchedWith,
        translated: result.translated,
      };
    } else {
      match = await findLoincCodeSequential(query);
    }

    if (!match) {
      return res.status(404).json({ error: "No LOINC match found", ...meta });
    }

    const panelChildren = await step4_expandPanel(match.loinc_num);
    res.json({ match, panelChildren, ...meta });
  } catch (e) {
    res.status(500).json({ error: String(e?.message || e) });
  }
});

/**
 * Input: { testName, value, unit, ocrText? }
 * Output: loinc match + explanation (via Groq)
 */
/** POST /api/analyse - Ø§Ø³ØªØ®Ø¯Ø§Ù… Layout-Aware OCR Pipeline (OpenCV + Surya) */
app.post("/api/analyse", async (req, res) => {
  console.log('=== /api/analyse called ===', new Date().toISOString());
  console.log('Request body keys:', Object.keys(req.body || {}));
  console.log('imageBase64 length:', req.body?.imageBase64?.length || 0);
  
  try {
    const { imageBase64, patientSex } = req.body || {};
    if (!imageBase64) {
      console.log('ERROR: imageBase64 is missing');
      return res.status(400).json({ error: "imageBase64 is required" });
    }

    // ØªØ­ÙˆÙŠÙ„ base64 Ø¥Ù„Ù‰ buffer
    const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, "");
    const buffer = Buffer.from(base64Data, 'base64');

    // Ø¥Ø±Ø³Ø§Ù„ Ø¥Ù„Ù‰ Layout-Aware OCR service
    const ocrServiceUrl = process.env.OCR_SERVICE_URL || 'http://localhost:8001';
    
    // Ø¥Ù†Ø´Ø§Ø¡ boundary Ø¹Ø´ÙˆØ§Ø¦ÙŠ Ù„Ù€ multipart/form-data
    const boundary = '----WebKitFormBoundary' + Math.random().toString(16).substr(2, 16);
    
    // Ø¥Ù†Ø´Ø§Ø¡ multipart body Ø¨Ø´ÙƒÙ„ ØµØ­ÙŠØ­
    const header = `--${boundary}\r\nContent-Disposition: form-data; name="image"\r\n\r\n`;
    const footer = `\r\n--${boundary}--\r\n`;
    
    const body = Buffer.concat([
      Buffer.from(header, 'utf-8'),
      Buffer.from(imageBase64, 'utf-8'),
      Buffer.from(footer, 'utf-8')
    ]);

    const response = await fetch(`${ocrServiceUrl}/api/analyse`, {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
      },
      body: body,
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Layout-Aware OCR service error: ${response.status} ${errorText}`);
    }

    const ocrResult = await response.json();
    console.log('Layout-Aware OCR Service Response:', JSON.stringify(ocrResult, null, 2));

    if (!ocrResult.success) {
      return res.status(500).json({ error: ocrResult.error || "OCR processing failed" });
    }

    // Ø§Ø³ØªØ®Ø±Ø§Ø¬ Ø§Ù„Ø§Ø®ØªØ¨Ø§Ø±Ø§Øª Ù…Ù† Ø§Ù„Ù†ØªÙŠØ¬Ø©
    const parsedTests = ocrResult.tests || [];
    console.log(`Received ${parsedTests.length} tests from Layout-Aware OCR`);

    // ØªØ­ÙˆÙŠÙ„ format Ù…Ù† OCR Service Ø¥Ù„Ù‰ format Backend
    const backendTests = parsedTests.map(test => ({
      testName: test.name,
      value: test.value,
      unit: test.unit,
      reference: test.reference,
      confidence: test.confidence || 0.0,
      is_uncertain: test.is_uncertain || false
    }));

    // Validation Ùˆ Normalization
    const validatedTests = validateAndNormalize(backendTests);
    console.log(`After validation: ${validatedTests.length} valid tests`);

    // ØªØ£ÙƒØ¯ Ø£Ù† ÙƒØªØ§Ù„ÙˆØ¬ Ø§Ù„Ù…Ø±Ø§Ø¬Ø¹ Ù…Ø­Ù…Ù‘Ù„
    if (catalogStats().count === 0) {
      try {
        await loadAnalyseCatalog(pool);
      } catch (e) {
        console.warn("Analyse catalog load failed:", e?.message || e);
      }
    }

    // LOINC Matching Ùˆ Enrichment
    const analyses = await buildLoincAnalyses(validatedTests, { patientSex: patientSex || req.body?.sex || null });

    res.json({
      success: true,
      parsedCount: validatedTests.length,
      loincUsed: analyses.some((a) => a.loincCode),
      loincMatchCount: analyses.filter((a) => a.loincCode).length,
      analyses,
      processingInfo: ocrResult.processing_info || {},
      metadata: ocrResult.metadata || {}
    });

  } catch (e) {
    console.error('Error in /api/analyse:', e);
    res.status(500).json({ error: String(e?.message || e) });
  }
});

/** POST /api/ocr-paddle - Ø§Ø³ØªØ®Ø¯Ø§Ù… PaddleOCR service (legacy) */
app.post("/api/ocr-paddle", async (req, res) => {
  console.log('=== /api/ocr-paddle called ===', new Date().toISOString());
  console.log('Request body keys:', Object.keys(req.body || {}));
  console.log('imageBase64 length:', req.body?.imageBase64?.length || 0);
  
  try {
    const { imageBase64 } = req.body || {};
    if (!imageBase64) {
      console.log('ERROR: imageBase64 is missing');
      return res.status(400).json({ error: "imageBase64 is required" });
    }

    // ØªØ­ÙˆÙŠÙ„ base64 Ø¥Ù„Ù‰ buffer
    const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, "");
    const buffer = Buffer.from(base64Data, 'base64');

    // Ø¥Ø±Ø³Ø§Ù„ Ø¥Ù„Ù‰ PaddleOCR service
    const ocrServiceUrl = process.env.OCR_SERVICE_URL || 'http://localhost:8001';
    
    // Ø¥Ù†Ø´Ø§Ø¡ boundary Ø¹Ø´ÙˆØ§Ø¦ÙŠ Ù„Ù€ multipart/form-data
    const boundary = '----WebKitFormBoundary' + Math.random().toString(16).substr(2, 16);
    
    // Ø¥Ù†Ø´Ø§Ø¡ multipart body Ø¨Ø´ÙƒÙ„ ØµØ­ÙŠØ­
    const header = `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="image.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`;
    const footer = `\r\n--${boundary}--\r\n`;
    
    const body = Buffer.concat([
      Buffer.from(header, 'utf-8'),
      buffer,
      Buffer.from(footer, 'utf-8')
    ]);

    const response = await fetch(`${ocrServiceUrl}/api/ocr`, {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
      },
      body: body,
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`OCR service error: ${response.status} ${errorText}`);
    }

    const ocrResult = await response.json();
    console.log('OCR Service Response:', JSON.stringify(ocrResult, null, 2));

    // Ø§Ø³ØªØ®Ø¯Ø§Ù… Ø§Ù„Ù†Øµ Ø§Ù„Ù…Ø³ØªØ®Ø±Ø¬ Ù…Ø¨Ø§Ø´Ø±Ø©
    const ocrText = ocrResult.text || "";
    
    // ØªØ­ÙˆÙŠÙ„ Ù†ØªØ§Ø¦Ø¬ OCR Ø¥Ù„Ù‰ format Ø§Ù„Ù…ØªÙˆØ§ÙÙ‚ Ù…Ø¹ parseLabLines
    let analyses = [];
    let parsedLines = [];

    // 1. Ù…Ø­Ø§ÙˆÙ„Ø© Ø§Ø³ØªØ®Ø±Ø§Ø¬ Ø§Ù„Ù†ØªØ§Ø¦Ø¬ Ù…Ø¨Ø§Ø´Ø±Ø© Ø¹Ø¨Ø± Ø§Ù„Ø°ÙƒØ§Ø¡ Ø§Ù„Ø§ØµØ·Ù†Ø§Ø¹ÙŠ Ø§Ù„Ø¨ØµØ±ÙŠ Multimodal (Groq Vision API)
    const cleanImageBase64 = buffer.toString('base64');
    if (GROQ_API_KEY && cleanImageBase64) {
      console.log('Attempting Multimodal Vision AI extraction from image...');
      const visionResults = await groqExtractLabTestsFromImage(cleanImageBase64);
      if (visionResults && visionResults.length > 0) {
        console.log(`Multimodal Vision AI successfully extracted ${visionResults.length} lab tests directly from image!`);
        parsedLines = visionResults;
      }
    }

    // 2. Ø¥Ø°Ø§ Ù„Ù… ØªØ±Ø¬Ø¹ Ø§Ù„Ù€ Vision API Ù†ØªØ§Ø¦Ø¬ØŒ Ù†Ø¹ØªÙ…Ø¯ Ø¹Ù„Ù‰ PaddleOCR + Groq AI Ø§Ù„Ù†ØµÙŠ Ø§Ù„Ù…Ø­Ø³Ù‘Ù†
    if (parsedLines.length === 0) {
      if (ocrResult.tests && Array.isArray(ocrResult.tests) && ocrResult.tests.length > 0) {
        console.log('Using structured tests from OCR service:', ocrResult.tests.length);
        parsedLines = ocrResult.tests.map(t => ({
          testName: t.name?.text || "",
          value: t.value?.text || "",
          unit: t.unit?.text || "",
          reference: t.reference_range || "",
          status: t.status || "unknown",
          confidence: t.confidence || 0.0,
          is_uncertain: t.is_uncertain || false,
          page: t.page || 1,
          bbox: {
            name: t.name?.bbox || [],
            value: t.value?.bbox || [],
            unit: t.unit?.bbox || []
          },
          rawLine: `${t.name?.text || ""} ${t.value?.text || ""} ${t.unit?.text || ""} ${t.reference_range || ""}`.trim(),
          ocrLine: `${t.name?.text || ""} ${t.value?.text || ""} ${t.unit?.text || ""} ${t.reference_range || ""}`.trim(),
          source: "ocr-layout-parser"
        }));
      } else if (ocrText) {
        console.log('Calling parseLabLines on OCR text (fallback)...');
        parsedLines = parseLabLines(ocrText);
      }

      // Ø¯Ù…Ø¬ ÙˆØªØµØ­ÙŠØ­ Ù†ØªØ§Ø¦Ø¬ PaddleOCR Ø¨ÙˆØ§Ø³Ø·Ø© Ø§Ù„Ø°ÙƒØ§Ø¡ Ø§Ù„Ø§ØµØ·Ù†Ø§Ø¹ÙŠ Groq (Llama 3.3 70B)
      if (GROQ_API_KEY && ocrText) {
        console.log('Enriching & verifying OCR results with Groq AI (llama-3.3-70b)...');
        const groqParsed = await groqExtractLabTests(ocrText, parsedLines);
        if (groqParsed && groqParsed.length > 0) {
          console.log(`Groq AI extracted & verified ${groqParsed.length} lab tests.`);
          parsedLines = groqParsed;
        }
      }
    }

    // ØªØµÙÙŠØ© Ø§Ù„Ù†ØªØ§Ø¦Ø¬ Ø§Ù„Ù…ÙƒØ±Ø±Ø© Ø§Ù„Ù†Ø§ØªØ¬Ø© Ø¹Ù† "Soit" ÙÙŠ Ø§Ù„ØªØ­Ø§Ù„ÙŠÙ„ Ø§Ù„ØªÙØµÙŠÙ„ÙŠØ©
    parsedLines = filterSoitDuplicates(parsedLines);

    // ØªØ£ÙƒØ¯ Ø£Ù† ÙƒØªØ§Ù„ÙˆØ¬ Ø§Ù„Ù…Ø±Ø§Ø¬Ø¹ Ù…Ù† Ù‚Ø§Ø¹Ø¯Ø© Ø§Ù„Ø¨ÙŠØ§Ù†Ø§Øª (donnees_analyse) Ù…Ø­Ù…Ù‘Ù„ Ø£ÙˆÙ„Ø§Ù‹ Ù‚Ø¨Ù„ Ø¥Ø«Ø±Ø§Ø¡ Ø§Ù„Ù†ØªØ§Ø¦Ø¬
    if (catalogStats().count === 0) {
      try {
        await loadAnalyseCatalog(pool);
      } catch (e) {
        console.warn("Analyse catalog load failed:", e?.message || e);
      }
    }

    analyses = await buildLoincAnalyses(parsedLines, { patientSex: req.body?.patientSex || req.body?.sex || null });

    res.json({
      success: true,
      parsedCount: parsedLines.length,
      loincUsed: analyses.some((a) => a.loincCode),
      loincMatchCount: analyses.filter((a) => a.loincCode).length,
      analyses,
      rawOcr: ocrResult,
    });
  } catch (e) {
    console.error('PaddleOCR error:', e);
    res.status(500).json({ error: String(e?.message || e) });
  }
});

/**
 * POST /api/drug/details
 * Get drug details with caching (MySQL -> openFDA -> Groq -> MySQL)
 */
app.post("/api/drug/details", async (req, res) => {
  try {
    const { drugName } = req.body || {};
    if (!drugName || drugName.trim().length === 0) {
      return res.status(400).json({ error: "Drug name is required" });
    }

    const searchTerm = drugName.trim();

    // Step 1: Check MySQL cache first
    const [cachedRows] = await pool.query(
      "SELECT * FROM drug_details WHERE brand_name = ?",
      [searchTerm]
    );

    if (cachedRows.length > 0) {
      // Check if data is stale (older than 30 days)
      const cachedDate = new Date(cachedRows[0].last_checked);
      const today = new Date();
      const daysDiff = (today - cachedDate) / (1000 * 60 * 60 * 24);
      
      if (daysDiff < 30) {
        // Return cached data with proper structure
        const cached = cachedRows[0];
        const cachedData = {
          brand_name: cached.brand_name,
          generic_name: cached.generic_name,
          manufacturer: cached.manufacturer,
          active_ingredient: cached.active_ingredient,
          indications: cached.indications,
          adult_dosage: cached.adult_dosage || "",
          pediatric_dosage: cached.pediatric_dosage || "",
          route_of_administration: cached.route_of_administration || "",
          contraindications: cached.contraindications,
          warnings: cached.warnings,
          side_effects: {
            common: cached.side_effects_common ? JSON.parse(cached.side_effects_common) : [],
            serious: cached.side_effects_serious ? JSON.parse(cached.side_effects_serious) : []
          },
          drug_interactions: cached.drug_interactions,
          pregnancy: cached.pregnancy,
          pediatric_use: cached.pediatric_use,
          geriatric_use: cached.geriatric_use,
          clinical_pharmacology: cached.clinical_pharmacology,
          storage: cached.storage,
          source: cached.source,
          last_checked: cached.last_checked
        };
        
        return res.json({
          success: true,
          data: cachedData,
          cached: true
        });
      }
    }

    // Step 2: Fetch from openFDA API
    // First try by brand_name
    let fdaUrl = `https://api.fda.gov/drug/label.json?search=openfda.brand_name:"${encodeURIComponent(searchTerm)}"&limit=1`;
    let fdaResponse = await fetch(fdaUrl);
    
    let fdaData;
    if (fdaResponse.ok) {
      fdaData = await fdaResponse.json();
    }
    
    // If not found by brand_name, try by substance_name
    if (!fdaData?.results || fdaData.results.length === 0) {
      console.log(`Drug not found by brand_name "${searchTerm}", trying by substance_name...`);
      
      // Get substance name from medicaments table
      const [medRows] = await pool.query(
        "SELECT `Substance Active` FROM medicaments WHERE Nom = ?",
        [searchTerm]
      );
      
      if (medRows.length > 0 && medRows[0]['Substance Active']) {
        const substanceName = medRows[0]['Substance Active'];
        console.log(`Searching FDA by substance_name: "${substanceName}"`);
        
        fdaUrl = `https://api.fda.gov/drug/label.json?search=openfda.substance_name:"${encodeURIComponent(substanceName)}"&limit=1`;
        fdaResponse = await fetch(fdaUrl);
        
        if (fdaResponse.ok) {
          fdaData = await fdaResponse.json();
        }
      }
    }
    
    // If FDA API failed or no results, try French API as fallback
    if (!fdaResponse.ok || !fdaData?.results || fdaData.results.length === 0) {
      console.log(`FDA API failed or no results, trying French API...`);
      
            // Step 2.5: Try French API as fallback
      try {
        const frenchApiUrl = `https://medicaments-api.giygas.dev/v1/medicaments?search=${encodeURIComponent(searchTerm)}`;
        const frenchResponse = await fetch(frenchApiUrl);
        
        if (frenchResponse.ok) {
          const frenchData = await frenchResponse.json();
          
          if (frenchData && frenchData.length > 0) {
            const frenchDrug = frenchData[0];
            console.log(`Found drug in French API: ${frenchDrug.elementPharmaceutique}`);

            /* â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
               1.  Extract fields DIRECTLY from French API
                   (No AI needed â€” factual structured data)
            â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
            const seenSub = new Set();
            const uniqueComp = (frenchDrug.composition || []).filter(c => {
              if (!c.denominationSubstance || seenSub.has(c.denominationSubstance)) return false;
              seenSub.add(c.denominationSubstance);
              return true;
            });
            const activeIngredient = uniqueComp.map(c => c.denominationSubstance).filter(Boolean).join(', ');

            const compositionForDB = uniqueComp.map(c => ({
              substance: c.denominationSubstance || "",
              dosage:    c.dosage               || "",
              reference: c.referenceDosage      || "",
              type:      c.natureComposant       || ""
            }));

            const activePresentations = (frenchDrug.presentation || [])
              .filter(p => p.statusAdministratif === "PrÃ©sentation active")
              .map(p => ({
                label:          p.libelle            || "",
                cip13:          p.cip13              || "",
                prix:           p.prix ? `${p.prix} EUR` : null,
                remboursement:  p.tauxRemboursement  || null,
                accord:         p.agreement          || null,
                etat:           p.etatComercialisation || "",
                dateDeclaration:p.dateDeclaration    || ""
              }));

            const bestPresentation = activePresentations.find(p => p.accord === "oui" && p.prix)
              || activePresentations.find(p => p.prix)
              || activePresentations[0] || null;

            const conditionsList  = frenchDrug.conditions || [];
            const routeOfAdmin    = (frenchDrug.voiesAdministration || []).join(', ');
            const generiquesInfo  = (frenchDrug.generiques || []).map(g => ({
              libelle: g.libelle || "", type: g.type || ""
            }));

            const directFields = {
              brand_name:              frenchDrug.elementPharmaceutique || searchTerm,
              generic_name:            activeIngredient,
              manufacturer:            frenchDrug.titulaire             || "",
              active_ingredient:       activeIngredient,
              route_of_administration: routeOfAdmin,
              forme_pharmaceutique:    frenchDrug.formePharmaceutique   || "",
              date_amm:                frenchDrug.dateAMM               || "",
              statut_autorisation:     frenchDrug.statusAutorisation    || "",
              etat_commercialisation:  frenchDrug.etatComercialisation   || "",
              conditions_prescription: conditionsList,
              compositions:            compositionForDB,
              presentations:           activePresentations,
              generiques_info:         generiquesInfo,
              prix:                    bestPresentation?.prix           || null,
              remboursement:           bestPresentation?.remboursement  || null
            };

            /* â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
               2.  Ask Groq to produce medical analysis fields
                   using the active substance knowledge base
            â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
            const GROQ_API_KEY = process.env.GROQ_API_KEY;
            if (!GROQ_API_KEY) {
              console.warn('Groq API key not configured');
            } else {
              try {
                const groqContext = {
                  brandName:       directFields.brand_name,
                  activeSubstances:compositionForDB,
                  routeOfAdmin,
                  formePharm:      directFields.forme_pharmaceutique,
                  conditions:      conditionsList,
                  generiques:      generiquesInfo
                };

                const prompt = `Tu es un assistant medical expert en pharmacovigilance.\n\nVoici les donnees officielles du medicament "${directFields.brand_name}" issues de la base de donnees officielle francaise :\n\n${JSON.stringify(groqContext, null, 2)}\n\nEn te basant sur ces donnees et tes connaissances medicales sur les substances actives (${activeIngredient}), genere les informations cliniques suivantes en FRANCAIS.\n\nRegles :\n- N'invente rien qui ne soit pas coherent avec la substance active identifiee.\n- Si une information est vraiment inconnue, retourne null.\n- Les listes doivent contenir des elements concis.\n- Respecte les conditions de prescription : ${conditionsList.join(', ') || 'aucune condition speciale'}.\n\nRetourne UNIQUEMENT ce JSON :\n{\n  "indications": "4 a 6 phrases",\n  "clinical_pharmacology": "3 a 5 phrases",\n  "adult_dosage": "3 a 5 phrases sur la posologie adulte via ${routeOfAdmin}",\n  "pediatric_dosage": "3 a 5 phrases ou null",\n  "contraindications": "3 a 5 phrases",\n  "warnings": "3 a 5 phrases",\n  "side_effects_common": ["effet1","effet2","effet3","effet4","effet5"],\n  "side_effects_serious": ["effet1","effet2","effet3"],\n  "drug_interactions": "3 a 4 phrases",\n  "pregnancy": "2 a 3 phrases",\n  "pediatric_use": "2 a 3 phrases",\n  "geriatric_use": "2 a 3 phrases",\n  "storage": "2 phrases"\n}`;

                const groqResponse = await fetch("https://api.groq.com/openai/v1/chat/completions", {
                  method: "POST",
                  headers: { "Authorization": `Bearer ${GROQ_API_KEY}`, "Content-Type": "application/json" },
                  body: JSON.stringify({
                    model: process.env.GROQ_MODEL || "llama3-70b-8192",
                    messages: [
                      { role: "system", content: "Tu es un assistant medical. Retourne uniquement du JSON valide." },
                      { role: "user", content: prompt }
                    ],
                    temperature: 0.25, max_tokens: 2200,
                    response_format: { type: "json_object" }
                  })
                });

                if (groqResponse.ok) {
                  const groqData    = await groqResponse.json();
                  const groqContent = JSON.parse(groqData.choices[0].message.content);

                  const mergedData = {
                    ...directFields,
                    indications:           groqContent.indications            || null,
                    clinical_pharmacology: groqContent.clinical_pharmacology  || null,
                    adult_dosage:          groqContent.adult_dosage           || null,
                    pediatric_dosage:      groqContent.pediatric_dosage       || null,
                    contraindications:     groqContent.contraindications      || null,
                    warnings:              groqContent.warnings               || null,
                    side_effects_common:   Array.isArray(groqContent.side_effects_common)  ? groqContent.side_effects_common  : [],
                    side_effects_serious:  Array.isArray(groqContent.side_effects_serious) ? groqContent.side_effects_serious : [],
                    drug_interactions:     groqContent.drug_interactions      || null,
                    pregnancy:             groqContent.pregnancy              || null,
                    pediatric_use:         groqContent.pediatric_use          || null,
                    geriatric_use:         groqContent.geriatric_use          || null,
                    storage:               groqContent.storage                || null,
                    source:                "French API (Groq summarized)",
                    last_checked:          new Date().toISOString().split('T')[0]
                  };

                  try {
                    await pool.query(
                      `INSERT INTO drug_details
                      (brand_name,generic_name,manufacturer,active_ingredient,route_of_administration,
                       indications,adult_dosage,pediatric_dosage,contraindications,warnings,
                       side_effects_common,side_effects_serious,drug_interactions,pregnancy,
                       pediatric_use,geriatric_use,clinical_pharmacology,storage,
                       forme_pharmaceutique,date_amm,statut_autorisation,etat_commercialisation,
                       conditions_prescription,compositions,presentations,generiques_info,source,last_checked)
                      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,CURDATE())
                      ON DUPLICATE KEY UPDATE
                        generic_name=VALUES(generic_name),manufacturer=VALUES(manufacturer),
                        active_ingredient=VALUES(active_ingredient),route_of_administration=VALUES(route_of_administration),
                        indications=VALUES(indications),adult_dosage=VALUES(adult_dosage),
                        pediatric_dosage=VALUES(pediatric_dosage),contraindications=VALUES(contraindications),
                        warnings=VALUES(warnings),side_effects_common=VALUES(side_effects_common),
                        side_effects_serious=VALUES(side_effects_serious),drug_interactions=VALUES(drug_interactions),
                        pregnancy=VALUES(pregnancy),pediatric_use=VALUES(pediatric_use),
                        geriatric_use=VALUES(geriatric_use),clinical_pharmacology=VALUES(clinical_pharmacology),
                        storage=VALUES(storage),forme_pharmaceutique=VALUES(forme_pharmaceutique),
                        date_amm=VALUES(date_amm),statut_autorisation=VALUES(statut_autorisation),
                        etat_commercialisation=VALUES(etat_commercialisation),
                        conditions_prescription=VALUES(conditions_prescription),
                        compositions=VALUES(compositions),presentations=VALUES(presentations),
                        generiques_info=VALUES(generiques_info),source=VALUES(source),last_checked=CURDATE()`,
                      [
                        mergedData.brand_name, mergedData.generic_name, mergedData.manufacturer,
                        mergedData.active_ingredient, mergedData.route_of_administration,
                        mergedData.indications, mergedData.adult_dosage, mergedData.pediatric_dosage,
                        mergedData.contraindications, mergedData.warnings,
                        JSON.stringify(mergedData.side_effects_common), JSON.stringify(mergedData.side_effects_serious),
                        mergedData.drug_interactions, mergedData.pregnancy, mergedData.pediatric_use,
                        mergedData.geriatric_use, mergedData.clinical_pharmacology, mergedData.storage,
                        mergedData.forme_pharmaceutique, mergedData.date_amm, mergedData.statut_autorisation,
                        mergedData.etat_commercialisation,
                        JSON.stringify(mergedData.conditions_prescription), JSON.stringify(mergedData.compositions),
                        JSON.stringify(mergedData.presentations), JSON.stringify(mergedData.generiques_info),
                        mergedData.source
                      ]
                    );
                  } catch (dbErr) {
                    console.warn('DB upsert failed (run alter-drug-details-french.sql if needed):', dbErr?.message);
                  }

                  return res.json({ success: true, data: mergedData, cached: false });
                }
              } catch (groqError) {
                console.error('Groq error for French data:', groqError);
              }
            }

            // Fallback: direct fields only, no Groq
            const basicData = {
              ...directFields,
              indications:null, clinical_pharmacology:null,
              adult_dosage:null, pediatric_dosage:null,
              contraindications:null, warnings:null,
              side_effects_common:[], side_effects_serious:[],
              drug_interactions:null, pregnancy:null,
              pediatric_use:null, geriatric_use:null, storage:null,
              source: "French API (basic)",
              last_checked: new Date().toISOString().split('T')[0]
            };
            try {
              await pool.query(
                `INSERT IGNORE INTO drug_details(brand_name,generic_name,manufacturer,active_ingredient,
                 route_of_administration,forme_pharmaceutique,date_amm,statut_autorisation,
                 etat_commercialisation,conditions_prescription,compositions,presentations,
                 generiques_info,source,last_checked)
                 VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,CURDATE())`,
                [
                  basicData.brand_name, basicData.generic_name, basicData.manufacturer, basicData.active_ingredient,
                  basicData.route_of_administration, basicData.forme_pharmaceutique, basicData.date_amm,
                  basicData.statut_autorisation, basicData.etat_commercialisation,
                  JSON.stringify(basicData.conditions_prescription), JSON.stringify(basicData.compositions),
                  JSON.stringify(basicData.presentations), JSON.stringify(basicData.generiques_info), basicData.source
                ]
              );
            } catch (dbErr) { console.warn('Could not save to DB:', dbErr?.message); }

            return res.json({ success: true, data: basicData, cached: false });
          }
        }
      } catch (frenchError) {
        console.error('French API error:', frenchError);
      }
      
      return res.status(404).json({ error: "Drug not found in FDA or French database" });
    }

    const drugData = fdaData.results[0];
    const openfda = drugData.openfda || {};

    // Extract only needed fields, filtering out unnecessary metadata
    const extractedData = {
      openfda: {
        brand_name: (openfda.brand_name || []).slice(0, 2),
        generic_name: (openfda.generic_name || []).slice(0, 2),
        manufacturer_name: (openfda.manufacturer_name || []).slice(0, 2),
        substance_name: (openfda.substance_name || []).slice(0, 2)
      },
      indications_and_usage: (drugData.indications_and_usage || []).slice(0, 1).map(s => s.substring(0, 800)),
      dosage_and_administration: (drugData.dosage_and_administration || []).slice(0, 1).map(s => s.substring(0, 800)),
      contraindications: (drugData.contraindications || []).slice(0, 1).map(s => s.substring(0, 800)),
      warnings: (drugData.warnings || []).slice(0, 1).map(s => s.substring(0, 800)),
      adverse_reactions: (drugData.adverse_reactions || []).slice(0, 1).map(s => s.substring(0, 800)),
      drug_interactions: (drugData.drug_interactions || []).slice(0, 1).map(s => s.substring(0, 800)),
      pregnancy: (drugData.pregnancy || []).slice(0, 1).map(s => s.substring(0, 800)),
      pediatric_use: (drugData.pediatric_use || []).slice(0, 1).map(s => s.substring(0, 800)),
      geriatric_use: (drugData.geriatric_use || []).slice(0, 1).map(s => s.substring(0, 800)),
      clinical_pharmacology: (drugData.clinical_pharmacology || []).slice(0, 1).map(s => s.substring(0, 800)),
      storage_and_handling: (drugData.storage_and_handling || []).slice(0, 1).map(s => s.substring(0, 800))
    };

    // Step 3: Summarize with Groq
    const GROQ_API_KEY = process.env.GROQ_API_KEY;
    if (!GROQ_API_KEY) {
      return res.status(500).json({ error: "Groq API key not configured" });
    }

    let prompt = "You are a medical information assistant.\n\n";
    prompt += "Your task is to transform the following openFDA drug label into a clean, patient-friendly summary.\n\n";
    prompt += "Rules:\n";
    prompt += "- Use ONLY the information provided.\n";
    prompt += "- Do NOT invent or guess any information.\n";
    prompt += "- If a section is missing, return null.\n";
    prompt += "- Ignore duplicated paragraphs.\n";
    prompt += "- Ignore tables.\n";
    prompt += "- Ignore legal text.\n";
    prompt += "- Ignore manufacturing instructions.\n";
    prompt += "- Ignore handling procedures.\n";
    prompt += "- Ignore package information unless it is useful.\n";
    prompt += "- Ignore repeated dosage instructions.\n";
    prompt += "- Ignore physician-only details whenever possible.\n";
    prompt += "- The output must be in French.\n";
    prompt += "- Write naturally, not like AI.\n";
    prompt += "- Never copy large paragraphs.\n";
    prompt += "- Summarize every section independently.\n\n";
    prompt += "For each section use these rules:\n\n";
    prompt += "Brand\n";
    prompt += "- One short sentence.\n\n";
    prompt += "Generic Name\n";
    prompt += "- One short sentence.\n\n";
    prompt += "Manufacturer\n";
    prompt += "- One short sentence.\n\n";
    prompt += "Active Ingredient\n";
    prompt += "- Explain in one sentence what the active substance is.\n\n";
    prompt += "Indications\n";
    prompt += "- Explain what the medicine treats.\n";
    prompt += "- Write between 4 and 6 sentences.\n";
    prompt += "- Mention the main approved uses.\n";
    prompt += "- Mention important age limitations if available.\n\n";
    prompt += "Dosage\n";
    prompt += "You are an expert clinical pharmacist.\n";
    prompt += "You receive the JSON response from openFDA.\n";
    prompt += "Your job is to read ALL sections carefully, especially \"dosage_and_administration\".\n";
    prompt += "Never answer \"not specified\" unless the information is completely absent.\n";
    prompt += "Extract dosage information from anywhere in the text.\n\n";
    prompt += "For dosage, create two independent sections:\n\n";
    prompt += "1. Adult dosage\n";
    prompt += "- Include induction dose if available.\n";
    prompt += "- Include maintenance dose if available.\n";
    prompt += "- Include infusion rates.\n";
    prompt += "- Include important administration instructions.\n";
    prompt += "- Write 3-6 concise sentences.\n\n";
    prompt += "2. Pediatric dosage\n";
    prompt += "- Include age limits.\n";
    prompt += "- Include induction dose.\n";
    prompt += "- Include maintenance dose.\n";
    prompt += "- Mention differences from adults.\n";
    prompt += "- Write 3-6 concise sentences.\n\n";
    prompt += "If multiple dosage regimens exist (general anesthesia, ICU sedation, MAC sedation...), summarize the most common ones instead of listing every value.\n\n";
    prompt += "Never copy long paragraphs.\n";
    prompt += "Summarize in simple French.\n\n";
    prompt += "If the dosage truly does not exist, write:\n";
    prompt += "\"Aucune posologie officielle n'a Ã©tÃ© trouvÃ©e.\"\n\n";
    prompt += "Output JSON:\n";
    prompt += `{\n`;
    prompt += `  "adult_dosage":"...",\n`;
    prompt += `  "pediatric_dosage":"..."\n`;
    prompt += `}\n\n`;
    prompt += "Contraindications\n";
    prompt += "Explain clearly who must NOT use this medicine.\n";
    prompt += "Write 4â€“6 sentences.\n\n";
    prompt += "Warnings\n";
    prompt += "Summarize the major safety warnings.\n";
    prompt += "Write 5â€“7 sentences.\n";
    prompt += "Mention only clinically important risks.\n\n";
    prompt += "Adverse Reactions\n";
    prompt += "Separate into:\n\n";
    prompt += "Common Side Effects\n";
    prompt += "Serious Side Effects\n\n";
    prompt += "Each list should contain only the most relevant effects.\n\n";
    prompt += "Drug Interactions\n";
    prompt += "Explain the most important interactions.\n";
    prompt += "Write 4â€“6 sentences.\n\n";
    prompt += "Pregnancy\n";
    prompt += "Explain whether the medicine is recommended, not recommended or unknown during pregnancy.\n\n";
    prompt += "Pediatric Use\n";
    prompt += "Summarize use in children.\n\n";
    prompt += "Geriatric Use\n";
    prompt += "Summarize use in elderly patients.\n\n";
    prompt += "Clinical Pharmacology\n";
    prompt += "Explain in simple language how the medicine works.\n";
    prompt += "Write 3â€“5 sentences.\n\n";
    prompt += "Storage\n";
    prompt += "Summarize storage conditions in 2â€“3 sentences.\n\n";
    prompt += "Return ONLY this JSON.\n\n";
    prompt += `{\n`;
    prompt += `  "brand_name":"",\n`;
    prompt += `  "generic_name":"",\n`;
    prompt += `  "manufacturer":"",\n`;
    prompt += `  "active_ingredient":"",\n`;
    prompt += `  "indications":"",\n`;
    prompt += `  "adult_dosage":"",\n`;
    prompt += `  "pediatric_dosage":"",\n`;
    prompt += `  "route_of_administration":"",\n`;
    prompt += `  "contraindications":"",\n`;
    prompt += `  "warnings":"",\n`;
    prompt += `  "side_effects":{\n`;
    prompt += `      "common":[],\n`;
    prompt += `      "serious":[]\n`;
    prompt += `  },\n`;
    prompt += `  "drug_interactions":"",\n`;
    prompt += `  "pregnancy":"",\n`;
    prompt += `  "pediatric_use":"",\n`;
    prompt += `  "geriatric_use":"",\n`;
    prompt += `  "clinical_pharmacology":"",\n`;
    prompt += `  "storage":""\n`;
    prompt += `}\n\n`;
    prompt += "Here is the openFDA data:\n";
    prompt += JSON.stringify(extractedData, null, 2);

    const groqResponse = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${GROQ_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || "llama3-70b-8192",
        messages: [
          { role: "system", content: "You are a medical assistant. Always return valid JSON only, no additional text." },
          { role: "user", content: prompt }
        ],
        temperature: 0.3,
        max_tokens: 2000,
        response_format: { type: "json_object" }
      })
    });

    if (!groqResponse.ok) {
      if (groqResponse.status === 429) {
        console.error('Groq API rate limit exceeded, returning basic FDA data');
        // Return basic FDA data without Groq summarization
        const basicData = {
          brand_name: openfda.brand_name?.[0] || searchTerm,
          generic_name: openfda.generic_name?.[0] || "",
          manufacturer: openfda.manufacturer_name?.[0] || "",
          active_ingredient: openfda.substance_name?.[0] || "",
          indications: drugData.indications_and_usage?.[0]?.substring(0, 500) || "",
          adult_dosage: drugData.dosage_and_administration?.[0]?.substring(0, 500) || "",
          pediatric_dosage: "",
          route_of_administration: "",
          contraindications: drugData.contraindications?.[0]?.substring(0, 500) || "",
          warnings: drugData.warnings?.[0]?.substring(0, 500) || "",
          side_effects_common: [],
          side_effects_serious: [],
          drug_interactions: drugData.drug_interactions?.[0]?.substring(0, 500) || "",
          pregnancy: drugData.pregnancy?.[0]?.substring(0, 500) || "",
          pediatric_use: drugData.pediatric_use?.[0]?.substring(0, 500) || "",
          geriatric_use: drugData.geriatric_use?.[0]?.substring(0, 500) || "",
          clinical_pharmacology: drugData.clinical_pharmacology?.[0]?.substring(0, 500) || "",
          storage: drugData.storage_and_handling?.[0]?.substring(0, 500) || "",
          source: "openFDA",
          last_checked: new Date().toISOString().split('T')[0]
        };

        return res.json({
          success: true,
          data: basicData,
          cached: false,
          note: "Basic data from FDA (AI summarization unavailable due to rate limit)"
        });
      }
      throw new Error(`Groq API error: ${groqResponse.status}`);
    }

    const groqData = await groqResponse.json();
    const summaryText = groqData.choices?.[0]?.message?.content || "{}";
    
    let summary;
    try {
      summary = JSON.parse(summaryText);
    } catch (e) {
      console.error('Failed to parse Groq JSON response:', summaryText);
      return res.status(500).json({ error: "Failed to parse summary from Groq" });
    }

    // Step 4: Save to MySQL with new structure (only if not already exists)
    const brandName = openfda.brand_name?.[0] || searchTerm;
    const genericName = summary.generic_name || openfda.generic_name?.[0] || "";
    const manufacturer = summary.manufacturer || openfda.manufacturer_name?.[0] || "";

    await pool.query(
      `INSERT IGNORE INTO drug_details 
      (brand_name, generic_name, manufacturer, active_ingredient, indications, 
       adult_dosage, pediatric_dosage, route_of_administration,
       contraindications, warnings, side_effects_common, side_effects_serious,
       drug_interactions, pregnancy, pediatric_use, geriatric_use,
       clinical_pharmacology, storage, source, last_checked)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURDATE())`,
      [
        brandName,
        genericName,
        manufacturer,
        summary.active_ingredient || "",
        summary.indications || "",
        summary.adult_dosage || "",
        summary.pediatric_dosage || "",
        summary.route_of_administration || "",
        summary.contraindications || "",
        summary.warnings || "",
        JSON.stringify(summary.side_effects?.common || []),
        JSON.stringify(summary.side_effects?.serious || []),
        summary.drug_interactions || "",
        summary.pregnancy || "",
        summary.pediatric_use || "",
        summary.geriatric_use || "",
        summary.clinical_pharmacology || "",
        summary.storage || "",
        "openFDA"
      ]
    );

    // Step 5: Return the data with new structure
    const finalData = {
      brand_name: brandName,
      generic_name: genericName,
      manufacturer: manufacturer,
      active_ingredient: summary.active_ingredient || "",
      indications: summary.indications || "",
      adult_dosage: summary.adult_dosage || "",
      pediatric_dosage: summary.pediatric_dosage || "",
      route_of_administration: summary.route_of_administration || "",
      contraindications: summary.contraindications || "",
      warnings: summary.warnings || "",
      side_effects: {
        common: summary.side_effects?.common || [],
        serious: summary.side_effects?.serious || []
      },
      drug_interactions: summary.drug_interactions || "",
      pregnancy: summary.pregnancy || "",
      pediatric_use: summary.pediatric_use || "",
      geriatric_use: summary.geriatric_use || "",
      clinical_pharmacology: summary.clinical_pharmacology || "",
      storage: summary.storage || "",
      source: "openFDA",
      last_checked: new Date().toISOString().split('T')[0]
    };

    res.json({
      success: true,
      data: finalData,
      cached: false
    });
  } catch (e) {
    console.error('Error getting drug details:', e);
    res.status(500).json({ error: String(e?.message || e) });
  }
});

/**
 * POST /api/drug/extract-name
 * Extract drug name from OCR text using Groq
 */
app.post("/api/drug/extract-name", async (req, res) => {
  try {
    const { ocrText } = req.body || {};
    if (!ocrText || ocrText.trim().length === 0) {
      return res.status(400).json({ error: "OCR text is required" });
    }

    const prompt = `You are a medical text extraction expert. Your task is to extract the drug name from the following OCR text.

OCR Text:
"${ocrText}"

Rules:
- Extract the main drug name (brand name or generic name)
- Ignore instructions, warnings, and other text
- Return ONLY the drug name in French or English
- If no clear drug name is found, return "unknown"
- Do not include any explanation or additional text

Return ONLY the drug name as a plain string.`;

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${process.env.GROQ_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        messages: [
          { role: "user", content: prompt }
        ],
        temperature: 0.1,
        max_tokens: 100
      })
    });

    if (!response.ok) {
      throw new Error(`Groq API error: ${response.status}`);
    }

    const data = await response.json();
    const drugName = data.choices[0]?.message?.content?.trim() || "unknown";

    res.json({
      success: true,
      drugName: drugName
    });
  } catch (e) {
    console.error('Error extracting drug name:', e);
    res.status(500).json({ error: String(e?.message || e) });
  }
});

/**
 * POST /api/drug/fda-details
 * Fetch drug details from openFDA API
 */
app.post("/api/drug/fda-details", async (req, res) => {
  try {
    const { drugName } = req.body || {};
    if (!drugName || drugName.trim().length === 0) {
      return res.status(400).json({ error: "Drug name is required" });
    }

    const searchTerm = drugName.trim();
    const fdaUrl = `https://api.fda.gov/drug/label.json?search=openfda.brand_name:"${encodeURIComponent(searchTerm)}"&limit=1`;

    const response = await fetch(fdaUrl);
    if (!response.ok) {
      throw new Error(`FDA API error: ${response.status}`);
    }

    const data = await response.json();
    
    if (!data.results || data.results.length === 0) {
      return res.status(404).json({ error: "Drug not found in FDA database" });
    }

    const drugData = data.results[0];
    const openfda = drugData.openfda || {};

    res.json({
      success: true,
      data: {
        openfda: {
          brand_name: openfda.brand_name || [],
          generic_name: openfda.generic_name || [],
          manufacturer_name: openfda.manufacturer_name || [],
          substance_name: openfda.substance_name || [],
          route: openfda.route || [],
          dosage_form: openfda.dosage_form || []
        },
        indications_and_usage: drugData.indications_and_usage || [],
        dosage_and_administration: drugData.dosage_and_administration || [],
        contraindications: drugData.contraindications || [],
        warnings: drugData.warnings || [],
        adverse_reactions: drugData.adverse_reactions || [],
        drug_interactions: drugData.drug_interactions || [],
        use_in_specific_populations: drugData.use_in_specific_populations || [],
        pregnancy: drugData.pregnancy || [],
        pediatric_use: drugData.pediatric_use || [],
        geriatric_use: drugData.geriatric_use || [],
        clinical_pharmacology: drugData.clinical_pharmacology || [],
        overdosage: drugData.overdosage || [],
        how_supplied: drugData.how_supplied || [],
        storage_and_handling: drugData.storage_and_handling || []
      }
    });
  } catch (e) {
    console.error('Error fetching FDA details:', e);
    res.status(500).json({ error: String(e?.message || e) });
  }
});

/**
 * POST /api/drug/summarize
 * Summarize FDA drug data using Groq - returns JSON only
 */
app.post("/api/drug/summarize", async (req, res) => {
  try {
    const { drugData } = req.body || {};
    if (!drugData) {
      return res.status(400).json({ error: "Drug data is required" });
    }

    const GROQ_API_KEY = process.env.GROQ_API_KEY;
    if (!GROQ_API_KEY) {
      return res.status(500).json({ error: "Groq API key not configured" });
    }

    // Build prompt for JSON summarization
    let prompt = "You are a medical assistant. Summarize each section independently.\n\n";
    prompt += "Rules:\n";
    prompt += "- Do not invent information.\n";
    prompt += "- Keep every summary between 1 and 2 sentences.\n";
    prompt += "- Use simple French.\n";
    prompt += "- Return JSON only.\n\n";
    prompt += "Return:\n";
    prompt += `{\n`;
    prompt += `  "brand_name":"",\n`;
    prompt += `  "generic_name":"",\n`;
    prompt += `  "manufacturer":"",\n`;
    prompt += `  "active_ingredient":"",\n`;
    prompt += `  "indications":"",\n`;
    prompt += `  "dosage":"",\n`;
    prompt += `  "contraindications":"",\n`;
    prompt += `  "warnings":"",\n`;
    prompt += `  "side_effects":"",\n`;
    prompt += `  "drug_interactions":"",\n`;
    prompt += `  "pregnancy":"",\n`;
    prompt += `  "clinical_pharmacology":"",\n`;
    prompt += `  "storage":""\n`;
    prompt += `}\n\n`;
    prompt += "FDA DATA:\n";
    prompt += JSON.stringify(drugData, null, 2);

    const groqResponse = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${GROQ_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || "llama3-70b-8192",
        messages: [
          { role: "system", content: "You are a medical assistant. Always return valid JSON only, no additional text." },
          { role: "user", content: prompt }
        ],
        temperature: 0.3,
        max_tokens: 2000,
        response_format: { type: "json_object" }
      })
    });

    if (!groqResponse.ok) {
      throw new Error(`Groq API error: ${groqResponse.status}`);
    }

    const groqData = await groqResponse.json();
    const summaryText = groqData.choices?.[0]?.message?.content || "{}";
    
    // Parse JSON response
    let summary;
    try {
      summary = JSON.parse(summaryText);
    } catch (e) {
      console.error('Failed to parse Groq JSON response:', summaryText);
      return res.status(500).json({ error: "Failed to parse summary from Groq" });
    }

    res.json({
      success: true,
      summary: summary
    });
  } catch (e) {
    console.error('Error summarizing drug data:', e);
    res.status(500).json({ error: String(e?.message || e) });
  }
});

/**
 * POST /api/medicaments/search
 * Search for drugs by exact name or active substance
 */
app.post("/api/medicaments/search", async (req, res) => {
  try {
    const { query } = req.body || {};
    if (!query || query.trim().length === 0) {
      return res.status(400).json({ error: "Query is required" });
    }

    const searchTerm = query.trim();
    
    // Search for exact match in Nom or Substance Active
    const [rows] = await pool.query(
      `
      SELECT 
        Nom,
        Dosage,
        \`Substance Active\`,
        \`Présentation\` AS \`Présentation\`,
        Type,
        PPV,
        PH,
        Statut
      FROM medicaments
      WHERE Nom = ? OR \`Substance Active\` = ?
      `,
      [searchTerm, searchTerm]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "Drug not found" });
    }

    // Get alternatives (same active substance)
    const [alternatives] = await pool.query(
      `
      SELECT 
        Nom,
        Dosage,
        \`Substance Active\`,
        \`Présentation\` AS \`Présentation\`,
        Type,
        PPV,
        PH,
        Statut
      FROM medicaments
      WHERE \`Substance Active\` = ? AND Nom != ?
      `,
      [rows[0]['Substance Active'], rows[0].Nom]
    );

    res.json({
      success: true,
      drug: rows[0],
      alternatives: alternatives
    });
  } catch (e) {
    console.error('Error searching medicaments:', e);
    res.status(500).json({ error: String(e?.message || e) });
  }
});

/**
 * Input: { ocrText, userQuestion? }
 * ÙŠØ³ØªØ®Ø±Ø¬ Ø£Ø³Ø·Ø± Ø§Ù„ØªØ­Ø§Ù„ÙŠÙ„ Ù…Ù† OCR Ø«Ù… ÙŠØ·Ø¨Ù‚ Ø®Ø·Ø© LOINC + Groq
 */
app.post("/api/analyze-ocr", async (req, res) => {
  try {
    const ocrText = String(req.body?.ocrText || "").trim();
    const userQuestion = String(req.body?.userQuestion || "").trim();
    const patientSex = req.body?.patientSex || req.body?.sex || null;
    const imageBase64 = req.body?.imageBase64 || null;

    if (!ocrText && !imageBase64) return res.status(400).json({ error: "ocrText or imageBase64 is required" });

    // ØªØ£ÙƒØ¯ Ø£Ù† ÙƒØªØ§Ù„ÙˆØ¬ Ø§Ù„Ù…Ø±Ø§Ø¬Ø¹ Ù…Ø­Ù…Ù‘Ù„
    if (catalogStats().count === 0) {
      try {
        await loadAnalyseCatalog(pool);
      } catch (e) {
        console.warn("Analyse catalog load failed:", e?.message || e);
      }
    }

    let parsedLines = [];

    // Ø¥Ø°Ø§ ÙƒØ§Ù†Øª Ø§Ù„ØµÙˆØ±Ø© Ù…ØªØ§Ø­Ø©ØŒ Ø§Ø³ØªØ®Ø¯Ù… Groq Vision API Ø£ÙˆÙ„Ø§Ù‹
    if (imageBase64) {
      parsedLines = await groqExtractLabTestsFromImage(imageBase64);
    }

    // Ø¥Ø°Ø§ Ù„Ù… Ù†Ø­ØµÙ„ Ø¹Ù„Ù‰ Ù†ØªØ§Ø¦Ø¬ Ù…Ù† Vision Ø£Ùˆ Ù„Ù… ØªÙƒÙ† Ø§Ù„ØµÙˆØ±Ø© Ù…ØªØ§Ø­Ø©ØŒ Ø§Ø³ØªØ®Ø¯Ù… OCR Ø§Ù„Ù†ØµÙŠ
    if (parsedLines.length === 0 && ocrText) {
      parsedLines = parseLabLines(ocrText);
    }

    // Fallback Ø¥Ù„Ù‰ Groq Ù…Ø¹ Ø§Ù„Ù†Øµ Ø¥Ø°Ø§ ÙØ´Ù„ Parser
    if (parsedLines.length === 0 && ocrText && ocrText.length > 40) {
      const groqLines = await groqExtractLabTests(ocrText);
      if (groqLines.length > 0) {
        parsedLines = groqLines;
      }
    }

    // ØªØµÙÙŠØ© Ø§Ù„Ù†ØªØ§Ø¦Ø¬ Ø§Ù„Ù…ÙƒØ±Ø±Ø© Ø§Ù„Ù†Ø§ØªØ¬Ø© Ø¹Ù† "Soit" ÙÙŠ Ø§Ù„ØªØ­Ø§Ù„ÙŠÙ„ Ø§Ù„ØªÙØµÙŠÙ„ÙŠØ©
    parsedLines = filterSoitDuplicates(parsedLines);

    let analyses = await buildLoincAnalyses(parsedLines, { patientSex });

    const structuredResults = analyses
      .map((a) => {
        const range =
          a.refRange ||
          formatRangeText({ min: a.refMin, max: a.refMax, upperOnly: a.refMax && !a.refMin });
        const loinc = a.match
          ? `LOINC ${a.match.loinc_num}`
          : "Ø¨Ø¯ÙˆÙ† LOINC";
        const src =
          a.refSource === "db"
            ? `Ù…Ø±Ø¬Ø¹ Ø§Ù„Ù‚Ø§Ø¹Ø¯Ø© (${a.dbParam || a.testName})`
            : a.refSource === "ocr"
              ? "Ù…Ø±Ø¬Ø¹ Ø§Ù„ØªÙ‚Ø±ÙŠØ±"
              : "Ø¨Ø¯ÙˆÙ† Ù…Ø±Ø¬Ø¹";
        return `- ${a.testName}: Ø§Ù„Ù‚ÙŠÙ…Ø©=${a.value} ${a.unit || ""} | Ø§Ù„Ù…Ø¯Ù‰=${range} | Ø§Ù„ØªÙ‚ÙŠÙŠÙ…=${a.statusLabel} | ${src} | ${loinc}
  ØªÙ„Ù…ÙŠØ­ Ø§Ù„ØªÙØ³ÙŠØ±: ${a.interpretationHint}`;
      })
      .join("\n");

    let explanation = generateExplanation(analyses);
    let explanationSource = "verified";

    // Ø³Ø¤Ø§Ù„ Ù…Ø®ØµØµ: Groq ÙŠÙØ¬ÙŠØ¨ Ø¹Ù„Ù‰ Ø§Ù„Ø³Ø¤Ø§Ù„ ÙÙ‚Ø· â€” Ø¯ÙˆÙ† Ø§Ø³ØªØ¨Ø¯Ø§Ù„ Ø§Ù„Ø´Ø±Ø­ Ø§Ù„Ù…ÙˆØ«ÙˆÙ‚
    if (userQuestion && userQuestion.length > 5) {
      const system = `Ø£Ù†Øª Ù…Ø³Ø§Ø¹Ø¯ Ø·Ø¨ÙŠ. Ø£Ø¬Ø¨ Ø¨Ø§Ù„Ø¹Ø±Ø¨ÙŠØ© Ø§Ù„ÙØµØ­Ù‰ ÙÙ‚Ø· â€” Ù…Ù…Ù†ÙˆØ¹ Ø§Ø³ØªØ®Ø¯Ø§Ù… Ø£ÙŠ Ù„ØºØ© Ø£Ø®Ø±Ù‰.
Ù‚ÙˆØ§Ø¹Ø¯ ØµØ§Ø±Ù…Ø©:
- Ø£Ø¬Ø¨ Ø¹Ù„Ù‰ Ø³Ø¤Ø§Ù„ Ø§Ù„Ù…Ø³ØªØ®Ø¯Ù… ÙÙ‚Ø· ÙÙŠ ÙÙ‚Ø±Ø© Ø£Ùˆ ÙÙ‚Ø±ØªÙŠÙ†.
- Ø§Ø³ØªØ®Ø¯Ù… Ø§Ù„Ù‚ÙŠÙ… Ù…Ù† "Ø§Ù„Ø¨ÙŠØ§Ù†Ø§Øª Ø§Ù„Ù…Ù‚ÙŠÙ‘Ù…Ø©" Ø­Ø±ÙÙŠØ§Ù‹ â€” Ù„Ø§ ØªØºÙŠÙ‘Ø± Ø£ÙŠ Ø±Ù‚Ù… ÙˆÙ„Ø§ Ù…Ø¯Ù‰ Ù…Ø±Ø¬Ø¹ÙŠ.
- Ù„Ø§ ØªØ¹ÙØ¯ ÙƒØªØ§Ø¨Ø© ÙƒÙ„ Ø§Ù„ØªØ­Ù„ÙŠÙ„Ø§Øª ÙˆÙ„Ø§ ØªØ°ÙƒØ± Ø£Ø¯ÙˆÙŠØ© Ø¥Ù„Ø§ Ø¥Ø°Ø§ Ø³ÙØ¦Ù„Øª Ø¹Ù†Ù‡Ø§ ØµØ±Ø§Ø­Ø©Ù‹.
- Ù„Ø§ ØªØ´Ø®Ù‘Øµ Ø£Ù…Ø±Ø§Ø¶Ø§Ù‹ Ù†Ù‡Ø§Ø¦ÙŠØ§Ù‹.`;

      const user = `Ø³Ø¤Ø§Ù„ Ø§Ù„Ù…Ø³ØªØ®Ø¯Ù…: ${userQuestion}

Ø§Ù„Ø¨ÙŠØ§Ù†Ø§Øª Ø§Ù„Ù…Ù‚ÙŠÙ‘Ù…Ø© (Ø§Ù„Ù…Ø±Ø¬Ø¹ Ø§Ù„ÙˆØ­ÙŠØ¯ Ù„Ù„Ø£Ø±Ù‚Ø§Ù…):
${structuredResults || "(Ù„Ø§ ØªÙˆØ¬Ø¯)"}`;

      try {
        const groqAnswer = await groqChat({ system, user });
        explanation = `${explanation}\n\n---\n\n**Ø¥Ø¬Ø§Ø¨Ø© Ø¹Ù„Ù‰ Ø³Ø¤Ø§Ù„Ùƒ**\n\n${groqAnswer}`;
        explanationSource = "verified+groq";
      } catch {
        // ÙŠØ¨Ù‚Ù‰ Ø§Ù„Ø´Ø±Ø­ Ø§Ù„Ù…ÙˆÙ„Ù‘Ø¯ Ù…Ø­Ù„ÙŠØ§Ù‹
      }
    }

    const loincMatchCount = analyses.filter((a) => a.match).length;
    const dbRefCount = analyses.filter((a) => a.refSource === "db").length;

    res.json({
      success: true,
      parsedLines,
      analyses,
      explanation,
      explanationSource,
      parsedCount: analyses.length,
      loincUsed: loincMatchCount > 0,
      loincMatchCount,
      dbRefCount,
      patientSex: patientSex || null,
    });
  } catch (e) {
    res.status(500).json({ error: String(e?.message || e) });
  }
});

app.post("/api/analyze-result", async (req, res) => {
  try {
    const testName = normalizeQuery(req.body?.testName);
    const value = String(req.body?.value || "").trim();
    const unit = String(req.body?.unit || "").trim();
    const ocrText = String(req.body?.ocrText || "").trim();

    if (!testName) return res.status(400).json({ error: "testName is required" });

    const loincResult = await findLoincWithTranslation(
      testName,
      findLoincCodeSequential,
      groqChat
    );
    const match = loincResult.match;
    if (!match) {
      return res.status(404).json({
        error: "No LOINC match found",
        originalQuery: loincResult.originalQuery,
        englishQuery: loincResult.englishQuery,
      });
    }

    const panelChildren = await step4_expandPanel(match.loinc_num);
    const panelContext =
      panelChildren.length > 0
        ? `Ù‡Ø°Ø§ Ø§Ù„ØªØ­Ù„ÙŠÙ„ Ø¹Ø¨Ø§Ø±Ø© Ø¹Ù† Panel ÙŠØ­ØªÙˆÙŠ Ø¹Ù„Ù‰ Ø¹Ù†Ø§ØµØ± ÙØ±Ø¹ÙŠØ© Ù…Ø«Ù„: ${panelChildren
            .slice(0, 30)
            .map((t) => t.display_name_for_form)
            .filter(Boolean)
            .join("ØŒ ")}.`
        : "";

    const system = `Ø£Ù†Øª Ù…Ø³Ø§Ø¹Ø¯ Ø·Ø¨ÙŠ. Ø£Ø¹Ø·Ù Ø´Ø±Ø­Ø§Ù‹ ØªÙˆØ¹ÙˆÙŠØ§Ù‹ ØºÙŠØ± ØªØ´Ø®ÙŠØµÙŠ. Ø¥Ø°Ø§ ÙƒØ§Ù† Ø§Ù„Ù†Øµ Ø¹Ø±Ø¨ÙŠÙ‹Ø§ Ø£Ø¬Ø¨ Ø¨Ø§Ù„Ø¹Ø±Ø¨ÙŠØ©ØŒ ÙˆØ¥Ù„Ø§ Ø¨Ø§Ù„ÙØ±Ù†Ø³ÙŠØ© Ø£Ùˆ Ø§Ù„Ø¥Ù†Ø¬Ù„ÙŠØ²ÙŠØ© Ø­Ø³Ø¨ Ø§Ù„Ø³ÙŠØ§Ù‚.`;

    const user = `
Ø§Ù„Ù…Ø¹Ø·ÙŠØ§Øª:
- testName: ${testName}
- LOINC: ${match.loinc_num}
- officialName: ${match.long_common_name || match.short_name || ""}
- value: ${value || "(ØºÙŠØ± Ù…ØªÙˆÙØ±)"}
- unit: ${unit || "(ØºÙŠØ± Ù…ØªÙˆÙØ±)"}
${panelContext ? `\nÙ…Ø¹Ù„ÙˆÙ…Ø© Ø¥Ø¶Ø§ÙÙŠØ©:\n- ${panelContext}\n` : ""}
${ocrText ? `\nÙ†Øµ OCR (Ù„Ù„Ø³ÙŠØ§Ù‚ ÙÙ‚Ø·):\n${ocrText}\n` : ""}

Ø§Ù„Ù…Ø·Ù„ÙˆØ¨:
1) Ù…Ø§ Ù‡Ùˆ Ø§Ù„ØªØ­Ù„ÙŠÙ„ ÙˆÙ…Ø§ ÙØ§Ø¦Ø¯ØªÙ‡ØŸ
2) Ù‚Ø±Ø§Ø¡Ø© Ø£ÙˆÙ„ÙŠØ© Ù„Ù„Ù‚ÙŠÙ…Ø© Ø¨Ø´ÙƒÙ„ Ø§Ø³ØªØ±Ø´Ø§Ø¯ÙŠ (Ø¨Ø¯ÙˆÙ† ØªØ´Ø®ÙŠØµ).
3) Ù…Ø§Ø°Ø§ ÙŠÙØ¹Ù„ Ø§Ù„Ù…Ø³ØªØ®Ø¯Ù… Ø¨Ø¹Ø¯ Ø°Ù„ÙƒØŸ (Ù†ØµÙŠØ­Ø© ÙˆØ¯ÙŠØ© Ù„Ù…Ø±Ø§Ø¬Ø¹Ø© Ø§Ù„Ø·Ø¨ÙŠØ¨).
`;

    const explanation = await groqChat({ system, user });

    res.json({
      success: true,
      match,
      panelChildren,
      explanation,
    });
  } catch (e) {
    res.status(500).json({ error: String(e?.message || e) });
  }
});

app.listen(PORT, async () => {
  console.log(`Backend listening on http://localhost:${PORT}`);
  try {
    const n = await loadAnalyseCatalog(pool);
    console.log(`Analyse catalog loaded: ${n} paramÃ¨tres (categories / types_analyse / donnees_analyse)`);
  } catch (e) {
    console.warn("Could not load analyse catalog:", e?.message || e);
  }
});


