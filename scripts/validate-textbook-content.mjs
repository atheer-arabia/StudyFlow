#!/usr/bin/env node
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const explicitRoot = process.argv[2];
const root = path.resolve(explicitRoot || 'textbook-content');
const errors = [];
const jsonFiles = [];

async function walk(dir) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch (error) {
    if (!explicitRoot && error.code === 'ENOENT') return;
    errors.push(`تعذر فتح مجلد المحتوى: ${dir} (${error.message})`);
    return;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(full);
    else if (entry.isFile() && /^chapter-.*\.json$/.test(entry.name)) jsonFiles.push(full);
  }
}

function checkFormula(value, file, pageNumber) {
  let depth = 0;
  for (const char of value) {
    if (char === '{') depth++;
    if (char === '}') depth--;
    if (depth < 0) break;
  }
  if (depth !== 0) errors.push(`${file}: أقواس LaTeX غير متوازنة في الصفحة ${pageNumber}`);
}

await walk(root);
if (!jsonFiles.length && !explicitRoot && !errors.length) {
  console.log('تخطي فحص المحتوى: لا توجد كتب محوّلة بعد؛ سيُفعّل الفحص تلقائياً عند إضافة ملفات الفصول.');
  process.exit(0);
}
if (!jsonFiles.length) errors.push('لم يُعثر على ملفات JSON؛ لا توجد بيانات كتب لفحصها.');

for (const file of jsonFiles) {
  let chapter;
  try {
    chapter = JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    errors.push(`${file}: JSON غير صالح: ${error.message}`);
    continue;
  }
  if (!chapter.bookId || !chapter.chapterId || !Number.isInteger(chapter.version)) {
    errors.push(`${file}: الحقول bookId وchapterId وversion مطلوبة.`);
  }
  if (!Array.isArray(chapter.lessons)) {
    errors.push(`${file}: lessons يجب أن تكون مصفوفة.`);
    continue;
  }
  const pageNumbers = [];
  for (const lesson of chapter.lessons) {
    if (!lesson.id || !Array.isArray(lesson.pages)) {
      errors.push(`${file}: درس بلا id أو pages صالحة.`);
      continue;
    }
    for (const page of lesson.pages) {
      if (!Number.isInteger(page.pageNumber) || page.pageNumber < 1) {
        errors.push(`${file}: رقم صفحة غير صالح في الدرس ${lesson.id}.`);
      } else pageNumbers.push(page.pageNumber);
      const review = page.visualAudit?.humanReview;
      if (!review || !['pending', 'reviewed', 'excluded'].includes(review.status)) {
        errors.push(`${file}: سجل المراجعة البشرية مفقود أو حالته غير صالحة في الصفحة ${page.pageNumber}.`);
      } else {
        for (const field of ['visualContent', 'pageNumberMatch', 'editionMatch']) {
          if (typeof review[field] !== 'string' || !review[field]) {
            errors.push(`${file}: حقل المراجعة ${field} مفقود في الصفحة ${page.pageNumber}.`);
          }
        }
        if (review.status === 'excluded' && !review.exclusionReason) {
          errors.push(`${file}: يجب توثيق سبب الاستبعاد في الصفحة ${page.pageNumber}.`);
        }
        if (review.status === 'reviewed' && (!review.reviewer || !review.reviewedAt)) {
          errors.push(`${file}: المراجعة المكتملة تتطلب اسم المراجع وتاريخها في الصفحة ${page.pageNumber}.`);
        }
      }
      if (!Array.isArray(page.blocks)) {
        errors.push(`${file}: blocks يجب أن تكون مصفوفة في الصفحة ${page.pageNumber}.`);
        continue;
      }
      for (const block of page.blocks) {
        if (block.type === 'image') {
          if (!block.assetId) {
            errors.push(`${file}: كتلة صورة بلا assetId في الصفحة ${page.pageNumber}.`);
          } else {
            const assetDir = path.join(path.dirname(file), 'assets');
            const candidates = await readdir(assetDir).catch(() => []);
            if (!candidates.some((name) => path.parse(name).name === block.assetId)) {
              errors.push(`${file}: الوسيط ${block.assetId} غير موجود ضمن assets/.`);
            }
          }
        }
        if (block.type === 'formula') checkFormula(block.latex || block.text || '', file, page.pageNumber);
        for (const value of [block.text, ...(block.items || []), ...(block.headers || []), ...(block.rows || []).flat()]) {
          if (typeof value === 'string' && /<\/?[a-z][^>]*>/i.test(value)) {
            errors.push(`${file}: وسم HTML غير مسموح في محتوى الكتاب (الصفحة ${page.pageNumber}).`);
          }
        }
      }
    }
  }
  const unique = new Set(pageNumbers);
  if (unique.size !== pageNumbers.length) errors.push(`${file}: توجد أرقام صفحات مكررة.`);
  const sorted = [...unique].sort((a, b) => a - b);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] !== sorted[i - 1] + 1) {
      errors.push(`${file}: تسلسل الصفحات غير متصل بين ${sorted[i - 1]} و${sorted[i]}.`);
    }
  }
}

if (errors.length) {
  console.error(`فشل التحقق: ${errors.length} ملاحظة`);
  for (const error of errors) console.error(`- ${error}`);
  process.exitCode = 1;
} else {
  console.log(`نجح التحقق البنيوي من ${jsonFiles.length} ملف فصل.`);
}
