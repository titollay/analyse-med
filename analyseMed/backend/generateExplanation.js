/**
 * توليد الشرح الطبي من البيانات المتحقق منها فقط (بدون Groq).
 */

import { isValidLabTest } from "./labTypes.js";
import { formatRangeText } from "./interpretLabValue.js";

function statusIcon(status) {
  if (status === "normal") return "✅";
  if (status === "low") return "⬇️";
  if (status === "high") return "⬆️";
  return "ℹ️";
}

/**
 * @param {Array} analyses - نتائج enrichLabResult
 */
export function generateExplanation(analyses) {
  const valid = analyses.filter(
    (a) =>
      isValidLabTest(a.testName) &&
      a.value &&
      !Number.isNaN(parseFloat(String(a.value).replace(",", ".")))
  );

  if (valid.length === 0) {
    return `**تعذّر تحليل التقرير**\n\nلم نتمكن من استخراج نتائج موثوقة من الصورة. تأكد من وضوح الصورة وحاول مجدداً، أو راجع طبيبك مع التقرير الأصلي.`;
  }

  const normalCount = valid.filter((a) => a.status === "normal").length;
  const abnormalCount = valid.filter((a) => a.status === "low" || a.status === "high").length;

  let text = `**ملخص التقرير**\n\n`;
  text += `تم تحليل **${valid.length}** مؤشراً من تقريرك. `;
  text += `**${normalCount}** ضمن المدى الطبيعي`;
  if (abnormalCount > 0) text += ` و **${abnormalCount}** خارج المدى الطبيعي`;
  text += `.\n\n`;

  text += `**تفاصيل التحليلات**\n\n`;

  for (const a of valid) {
    const range = a.refRange || formatRangeText({ min: a.refMin, max: a.refMax });
    const icon = statusIcon(a.status);

    text += `${icon} **${a.testName}**\n`;
    text += `- القيمة: **${a.value}** ${a.unit || ""}\n`;
    text += `- المدى المرجعي: ${range}\n`;
    text += `- التقييم: **${a.statusLabel}**\n\n`;
    text += `${a.interpretationHint}\n\n`;
  }

  text += `---\n\n`;
  text += `**تنبيه مهم**\n\n`;
  text += `هذه النتائج **ليست تشخيصاً نهائياً**. تم استخراج الأرقام آلياً من الصورة وقد تحتوي على أخطاء OCR. `;
  text += `يُرجى مراجعة طبيبك مع التقرير الأصلي للتفسير الدقيق وخطة المتابعة.\n`;

  return text;
}
