import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import mysql from "mysql2/promise";
import { parseLabLines, normalizeLabValue } from "./parseLabLines.js";
import { translateTestNamesForLoinc, findLoincWithTranslation } from "./translateForLoinc.js";
import { enrichLabResult, formatRangeText } from "./interpretLabValue.js";
import { generateExplanation } from "./generateExplanation.js";
import { isValidLabTest } from "./labTypes.js";

dotenv.config();

const PORT = Number(process.env.PORT || 8787);
const CORS_ORIGIN = process.env.CORS_ORIGIN || "http://localhost:5173";

const app = express();
app.use(cors({ origin: CORS_ORIGIN }));
app.use(express.json({ limit: "2mb" }));

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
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

  // جدول Common عندك غالباً بدون SHORTNAME (LOINC_NUM + LONG_COMMON_NAME فقط)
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
 * تنفيذ خطة البحث الرباعية:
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

async function groqChat({ system, user }) {
  if (!GROQ_API_KEY) throw new Error("Missing GROQ_API_KEY on backend");

  const resp = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      messages: [
        ...(system ? [{ role: "system", content: system }] : []),
        { role: "user", content: user },
      ],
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

/** استخراج أسماء التحاليل من OCR عبر Groq (fallback) */
async function groqExtractLabTests(ocrText) {
  const raw = await groqChat({
    system:
      "You extract structured lab results from OCR text. Return ONLY a valid JSON array, no markdown.",
    user: `List every lab test found in this medical report OCR.
Return JSON array: [{"testName":"...","value":"...","unit":"..."}]
Keep test names as written (French/Arabic OK). Include CBC items like Leucocytes, Hématies, Hémoglobine, Plaquettes.

OCR:
"""
${String(ocrText).slice(0, 4500)}
"""`,
  });

  const start = raw.indexOf("[");
  const end = raw.lastIndexOf("]");
  if (start === -1 || end === -1) return [];
  try {
    const arr = JSON.parse(raw.slice(start, end + 1));
    return Array.isArray(arr)
      ? arr
          .map((x) => {
            const testName = String(x.testName || x.name || "").trim();
            const value = normalizeLabValue(testName, String(x.value ?? "").trim());
            return {
              testName,
              value,
              unit: String(x.unit || "").trim(),
              rawLine: "groq-extract",
            };
          })
          .filter((x) => x.testName.length >= 2 && isValidLabTest(x.testName))
      : [];
  } catch {
    return [];
  }
}

async function buildLoincAnalyses(parsedLines) {
  const names = parsedLines.slice(0, 20).map((l) => l.testName);
  const translations = await translateTestNamesForLoinc(names, groqChat);
  const analyses = [];

  for (const line of parsedLines.slice(0, 20)) {
    const loincResult = await findLoincWithTranslation(
      line.testName,
      findLoincCodeSequential,
      groqChat,
      translations[line.testName]
    );
    const match = loincResult.match;
    const panelChildren = match ? await step4_expandPanel(match.loinc_num) : [];
    const enriched = enrichLabResult({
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
      });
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

/** يتحقق من وجود جداول LOINC في قاعدتك الحالية (بدون إنشاء أي شيء) */
app.get("/api/db-check", async (_req, res) => {
  try {
    const tables = getLoincTableConfig();
    const checks = {};

    for (const [key, name] of Object.entries(tables)) {
      checks[key] = { table: name, exists: await tableExists(name) };
    }

    const allOk = Object.values(checks).every((c) => c.exists);
    res.json({
      ok: allOk,
      database: process.env.DB_NAME,
      tables: checks,
      hint: allOk
        ? "كل الجداول موجودة — جاهز للبحث."
        : "بعض الجداول غير موجودة أو الاسم مختلف. عدّل TABLE_* في backend/.env",
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e?.message || e) });
  }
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
/**
 * Input: { ocrText, userQuestion? }
 * يستخرج أسطر التحاليل من OCR ثم يطبق خطة LOINC + Groq
 */
app.post("/api/analyze-ocr", async (req, res) => {
  try {
    const ocrText = String(req.body?.ocrText || "").trim();
    const userQuestion = String(req.body?.userQuestion || "").trim();

    if (!ocrText) return res.status(400).json({ error: "ocrText is required" });

    let parsedLines = parseLabLines(ocrText);
    let analyses = await buildLoincAnalyses(parsedLines);

    // إذا فشل Parser تماماً → استخراج محدود عبر Groq (تحاليل معروفة فقط)
    if (parsedLines.length === 0 && ocrText.length > 40) {
      const groqLines = await groqExtractLabTests(ocrText);
      if (groqLines.length > 0) {
        parsedLines = groqLines;
        analyses = await buildLoincAnalyses(parsedLines);
      }
    }

    const structuredResults = analyses
      .map((a) => {
        const range =
          a.refRange ||
          formatRangeText({ min: a.refMin, max: a.refMax, upperOnly: a.refMax && !a.refMin });
        const loinc = a.match
          ? `LOINC ${a.match.loinc_num}`
          : "بدون LOINC";
        return `- ${a.testName}: القيمة=${a.value} ${a.unit || ""} | المدى=${range} | التقييم=${a.statusLabel} | ${loinc}
  تلميح التفسير: ${a.interpretationHint}`;
      })
      .join("\n");

    let explanation = generateExplanation(analyses);
    let explanationSource = "verified";

    // سؤال مخصص: Groq يُجيب على السؤال فقط — دون استبدال الشرح الموثوق
    if (userQuestion && userQuestion.length > 5) {
      const system = `أنت مساعد طبي. أجب بالعربية الفصحى فقط — ممنوع استخدام أي لغة أخرى.
قواعد صارمة:
- أجب على سؤال المستخدم فقط في فقرة أو فقرتين.
- استخدم القيم من "البيانات المقيّمة" حرفياً — لا تغيّر أي رقم ولا مدى مرجعي.
- لا تعِد كتابة كل التحليلات ولا تذكر أدوية إلا إذا سُئلت عنها صراحةً.
- لا تشخّص أمراضاً نهائياً.`;

      const user = `سؤال المستخدم: ${userQuestion}

البيانات المقيّمة (المرجع الوحيد للأرقام):
${structuredResults || "(لا توجد)"}`;

      try {
        const groqAnswer = await groqChat({ system, user });
        explanation = `${explanation}\n\n---\n\n**إجابة على سؤالك**\n\n${groqAnswer}`;
        explanationSource = "verified+groq";
      } catch {
        // يبقى الشرح المولّد محلياً
      }
    }

    const loincMatchCount = analyses.filter((a) => a.match).length;

    res.json({
      success: true,
      parsedLines,
      analyses,
      explanation,
      explanationSource,
      parsedCount: analyses.length,
      loincUsed: loincMatchCount > 0,
      loincMatchCount,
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
        ? `هذا التحليل عبارة عن Panel يحتوي على عناصر فرعية مثل: ${panelChildren
            .slice(0, 30)
            .map((t) => t.display_name_for_form)
            .filter(Boolean)
            .join("، ")}.`
        : "";

    const system = `أنت مساعد طبي. أعطِ شرحاً توعوياً غير تشخيصي. إذا كان النص عربيًا أجب بالعربية، وإلا بالفرنسية أو الإنجليزية حسب السياق.`;

    const user = `
المعطيات:
- testName: ${testName}
- LOINC: ${match.loinc_num}
- officialName: ${match.long_common_name || match.short_name || ""}
- value: ${value || "(غير متوفر)"}
- unit: ${unit || "(غير متوفر)"}
${panelContext ? `\nمعلومة إضافية:\n- ${panelContext}\n` : ""}
${ocrText ? `\nنص OCR (للسياق فقط):\n${ocrText}\n` : ""}

المطلوب:
1) ما هو التحليل وما فائدته؟
2) قراءة أولية للقيمة بشكل استرشادي (بدون تشخيص).
3) ماذا يفعل المستخدم بعد ذلك؟ (نصيحة ودية لمراجعة الطبيب).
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

app.listen(PORT, () => {
  console.log(`Backend listening on http://localhost:${PORT}`);
});

