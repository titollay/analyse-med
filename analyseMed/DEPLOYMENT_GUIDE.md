# دليل تشغيل نظام AnalyseMed مع PaddleOCR

## نظرة عامة

تم استبدال Tesseract OCR بـ **PaddleOCR** مع **PP-Structure** لتحسين دقة استخراج التحاليل الطبية من الجداول والتقارير.

---

## المتطلبات

### 1. Python 3.8+
- للـ OCR Microservice

### 2. Node.js 18+
- للـ Backend و Frontend

### 3. MySQL
- لقاعدة البيانات

---

## خطوات التثبيت والتشغيل

### الخطوة 1: تشغيل OCR Microservice (Python)

```bash
cd ocr-service

# إنشاء بيئة افتراضية (اختياري لكن موصى به)
python -m venv venv

# تفعيل البيئة الافتراضية
# Windows:
venv\Scripts\activate
# Linux/Mac:
source venv/bin/activate

# تثبيت المكتبات
pip install -r requirements.txt

# نسخ ملف الإعدادات
cp env.example .env

# تعديل .env إذا لزم الأمر
# USE_GPU=false (للاستخدام بدون GPU)
# USE_GPU=true (للاستخدام مع GPU NVIDIA)

# تشغيل الخدمة
python main.py
```

الخدمة ستعمل على: `http://localhost:8001`

---

### الخطوة 2: تشغيل Backend (Node.js)

```bash
cd backend

# تثبيت المكتبات
npm install

# تشغيل الخادم
npm run dev
```

الخادم سيعمل على: `http://localhost:8787`

---

### الخطوة 3: تشغيل Frontend (React)

```bash
# في المجلد الرئيسي
npm install

# تشغيل التطبيق
npm run dev
```

التطبيق سيعمل على: `http://localhost:5173`

---

## التحقق من التشغيل

### 1. التحقق من OCR Service
```bash
curl http://localhost:8001/health
```

النتيجة المتوقعة:
```json
{
  "status": "healthy",
  "ocr_loaded": true,
  "structure_loaded": true,
  "gpu_enabled": false
}
```

### 2. التحقق من Backend
```bash
curl http://localhost:8787/api/health
```

---

## البنية المعمارية

```
┌─────────────┐
│   React     │
│  Frontend   │
└──────┬──────┘
       │ HTTP (imageBase64)
       ↓
┌─────────────┐
│  Node.js    │
│  Backend    │
│  :8787      │
└──────┬──────┘
       │ HTTP (multipart/form-data)
       ↓
┌─────────────┐
│  Python     │
│  PaddleOCR  │
│  Service    │
│  :8001      │
└─────────────┘
```

---

## API Endpoints الجديدة

### POST /api/ocr-paddle (Backend)
يستقبل صورة كـ base64 ويرسلها إلى OCR Service

**Request:**
```json
{
  "imageBase64": "data:image/jpeg;base64,...",
  "userQuestion": "سؤال اختياري"
}
```

**Response:**
```json
{
  "success": true,
  "parsedCount": 15,
  "loincUsed": true,
  "loincMatchCount": 12,
  "analyses": [...],
  "rawOcr": {...}
}
```

---

## استكشاف الأخطاء

### OCR Service لا يعمل

**المشكلة:** `ModuleNotFoundError: No module named 'paddleocr'`

**الحل:**
```bash
cd ocr-service
pip install -r requirements.txt
```

---

**المشكلة:** `CUDA out of memory`

**الحل:**
في `ocr-service/.env`:
```
USE_GPU=false
```

---

**المشكلة:** Models not downloading

**الحل:**
- تأكد من اتصال الإنترنت (المرة الأولى)
- تحقق من مساحة القرص (يحتاج ~500MB)

---

### Backend لا يتصل بـ OCR Service

**المشكلة:** `ECONNREFUSED`

**الحل:**
1. تأكد أن OCR Service يعمل على `localhost:8001`
2. تحقق من `.env` في backend:
   ```
   OCR_SERVICE_URL=http://localhost:8001
   ```

---

### Frontend لا يرسل الصور

**المشكلة:** خطأ في تحويل الصورة

**الحل:**
- تأكد من إزالة `tesseract.js` من `package.json`
- تحقق من Console في المتصفح (F12)

---

## الأداء

### بدون GPU
- **OCR Processing:** 2-5 ثواني للصورة
- **Table Detection:** 1-3 ثواني إضافية

### مع GPU (NVIDIA)
- **OCR Processing:** 0.5-1 ثانية
- **Table Detection:** 0.3-0.5 ثانية

---

## الميزات الجديدة

### ✅ PP-Structure
- كشف الجداول تلقائياً
- استخراج الخلايا بدقة
- الحفاظ على البنية الأصلية

### ✅ Image Preprocessing
- Auto-rotate
- Deskew
- Denoise
- Contrast enhancement
- Document border detection

### ✅ Multi-language
- English
- French
- Arabic
- كشف تلقائي للغة

### ✅ Confidence Scoring
- علامة uncertain للنتائج <80%
- عرض confidence لكل تحليل

---

## الملفات المعدلة

### Backend
- `server.js` - إضافة `/api/ocr-paddle` endpoint
- `package.json` - إضافة `form-data`

### Frontend
- `uploadAnalyse.jsx` - إزالة Tesseract، استخدام PaddleOCR
- `package.json` - إزالة `tesseract.js`

### جديد
- `ocr-service/main.py` - Python microservice
- `ocr-service/requirements.txt` - Python dependencies
- `ocr-service/README.md` - توثيق OCR service

---

## الترقية من Tesseract إلى PaddleOCR

### ما تم إزالته:
- ❌ Tesseract.js من frontend
- ❌ `createWorker` و `recognize`
- ❌ إعدادات Tesseract المعقدة

### ما تم إضافته:
- ✅ PaddleOCR Python service
- ✅ PP-Structure للجداول
- ✅ Image preprocessing متقدم
- ✅ Confidence scoring

---

## الدعم

إذا واجهت مشاكل:
1. تحقق من logs في كل خدمة
2. تأكد من تشغيل جميع الخدمات بالترتيب
3. راجع قسم استكشاف الأخطاء

---

## Future Extensions

النظام مصمم لدعم:
- ✅ تحاليل الدم (Hematology)
- ✅ التحاليل الكيميائية (Biochemistry)
- ✅ تحاليل البول (Urine)
- 📋 الوصفات الطبية (Prescriptions)
- 📋 الفواتير الطبية (Medical invoices)
- 📋 تقارير الأشعة (Radiology reports)
