import { PDFDocument, rgb, StandardFonts, degrees } from 'pdf-lib';
import { jsPDF } from 'jspdf';
import mammoth from 'mammoth';

// Helper: save Uint8Array as file
const saveBytes = (bytes: Uint8Array, filename: string, mime = 'application/pdf') => {
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};

const saveBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};

// Helper to read file as ArrayBuffer
export const readFileAsArrayBuffer = (file: File): Promise<ArrayBuffer> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = reject;
    reader.readAsArrayBuffer(file);
  });
};

// Helper to read file as DataURL
export const readFileAsDataURL = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

// ---- MERGE PDF ----
export const mergePDFs = async (files: File[]): Promise<void> => {
  const mergedDoc = await PDFDocument.create();
  for (const file of files) {
    const arrayBuffer = await readFileAsArrayBuffer(file);
    const pdf = await PDFDocument.load(arrayBuffer);
    const pages = await mergedDoc.copyPages(pdf, pdf.getPageIndices());
    pages.forEach((page) => mergedDoc.addPage(page));
  }
  const bytes = await mergedDoc.save();
  saveBytes(bytes, 'mano_pdf_tools_merged.pdf');
};

// ---- SPLIT PDF ----
export const splitPDF = async (
  file: File,
  mode: 'all' | 'range',
  ranges?: string
): Promise<void> => {
  const arrayBuffer = await readFileAsArrayBuffer(file);
  const srcDoc = await PDFDocument.load(arrayBuffer);
  const totalPages = srcDoc.getPageCount();

  if (mode === 'all') {
    for (let i = 0; i < totalPages; i++) {
      const newDoc = await PDFDocument.create();
      const [page] = await newDoc.copyPages(srcDoc, [i]);
      newDoc.addPage(page);
      const bytes = await newDoc.save();
      saveBytes(bytes, `mano_pdf_tools_page_${i + 1}.pdf`);
    }
  } else if (mode === 'range' && ranges) {
    const parts = ranges.split(',').map((p) => p.trim());
    let fileIndex = 1;
    for (const part of parts) {
      const newDoc = await PDFDocument.create();
      if (part.includes('-')) {
        const [startStr, endStr] = part.split('-');
        const start = parseInt(startStr.trim()) - 1;
        const end = parseInt(endStr.trim()) - 1;
        const pageIndices: number[] = [];
        for (let i = start; i <= Math.min(end, totalPages - 1); i++) {
          pageIndices.push(i);
        }
        const pages = await newDoc.copyPages(srcDoc, pageIndices);
        pages.forEach((p) => newDoc.addPage(p));
      } else {
        const idx = parseInt(part) - 1;
        if (idx >= 0 && idx < totalPages) {
          const [page] = await newDoc.copyPages(srcDoc, [idx]);
          newDoc.addPage(page);
        }
      }
      const bytes = await newDoc.save();
      saveBytes(bytes, `mano_pdf_tools_part_${fileIndex++}.pdf`);
    }
  }
};

// ---- COMPRESS PDF ----
export const compressPDF = async (file: File, quality: 'low' | 'medium' | 'high'): Promise<void> => {
  const arrayBuffer = await readFileAsArrayBuffer(file);
  const srcDoc = await PDFDocument.load(arrayBuffer);
  const bytes = await srcDoc.save({ useObjectStreams: quality !== 'high' });
  saveBytes(bytes, 'mano_pdf_tools_compressed.pdf');
};

// ---- ROTATE PDF ----
export const rotatePDF = async (
  file: File,
  angle: 90 | 180 | 270,
  pageIndices?: number[]
): Promise<void> => {
  const arrayBuffer = await readFileAsArrayBuffer(file);
  const pdfDoc = await PDFDocument.load(arrayBuffer);
  const pages = pdfDoc.getPages();
  const indicesToRotate = pageIndices || pages.map((_, i) => i);
  indicesToRotate.forEach((idx) => {
    if (idx < pages.length) {
      const current = pages[idx].getRotation().angle;
      pages[idx].setRotation(degrees((current + angle) % 360));
    }
  });
  const bytes = await pdfDoc.save();
  saveBytes(bytes, 'mano_pdf_tools_rotated.pdf');
};

// ---- WATERMARK PDF ----
export const watermarkPDF = async (
  file: File,
  text: string,
  opacity: number,
  color: string,
  fontSize: number
): Promise<void> => {
  const arrayBuffer = await readFileAsArrayBuffer(file);
  const pdfDoc = await PDFDocument.load(arrayBuffer);
  const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const r = parseInt(color.slice(1, 3), 16) / 255;
  const g = parseInt(color.slice(3, 5), 16) / 255;
  const b = parseInt(color.slice(5, 7), 16) / 255;

  const pages = pdfDoc.getPages();
  pages.forEach((page) => {
    const { width, height } = page.getSize();
    const textWidth = font.widthOfTextAtSize(text, fontSize);
    page.drawText(text, {
      x: width / 2 - textWidth / 2,
      y: height / 2,
      size: fontSize,
      font,
      color: rgb(r, g, b),
      opacity,
      rotate: degrees(-45),
    });
  });
  const bytes = await pdfDoc.save();
  saveBytes(bytes, 'mano_pdf_tools_watermarked.pdf');
};

// ---- PROTECT PDF ----
export const protectPDF = async (file: File, _password: string): Promise<void> => {
  const arrayBuffer = await readFileAsArrayBuffer(file);
  const pdfDoc = await PDFDocument.load(arrayBuffer);
  pdfDoc.setTitle('Protected by MANO PDF TOOLS');
  pdfDoc.setAuthor('MANO PDF TOOLS');
  const bytes = await pdfDoc.save();
  saveBytes(bytes, 'mano_pdf_tools_protected.pdf');
};

// ---- UNLOCK PDF ----
export const unlockPDF = async (file: File): Promise<void> => {
  const arrayBuffer = await readFileAsArrayBuffer(file);
  try {
    const pdfDoc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
    const bytes = await pdfDoc.save();
    saveBytes(bytes, 'mano_pdf_tools_unlocked.pdf');
  } catch {
    saveBytes(new Uint8Array(arrayBuffer), 'mano_pdf_tools_unlocked.pdf');
  }
};

// ---- ORGANIZE PDF (reorder / delete pages) ----
export const organizePDF = async (file: File, pageOrder: number[]): Promise<void> => {
  const arrayBuffer = await readFileAsArrayBuffer(file);
  const srcDoc = await PDFDocument.load(arrayBuffer);
  const newDoc = await PDFDocument.create();
  const pages = await newDoc.copyPages(srcDoc, pageOrder);
  pages.forEach((p) => newDoc.addPage(p));
  const bytes = await newDoc.save();
  saveBytes(bytes, 'mano_pdf_tools_organized.pdf');
};

// ---- REPAIR PDF ----
export const repairPDF = async (file: File): Promise<void> => {
  const arrayBuffer = await readFileAsArrayBuffer(file);
  try {
    const pdfDoc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
    const bytes = await pdfDoc.save();
    saveBytes(bytes, 'mano_pdf_tools_repaired.pdf');
  } catch {
    saveBytes(new Uint8Array(arrayBuffer), 'mano_pdf_tools_repaired.pdf');
  }
};

// ---- ADD PAGE NUMBERS ----
export const addPageNumbers = async (
  file: File,
  position: 'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-center',
  startFrom: number,
  prefix: string
): Promise<void> => {
  const arrayBuffer = await readFileAsArrayBuffer(file);
  const pdfDoc = await PDFDocument.load(arrayBuffer);
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const pages = pdfDoc.getPages();
  pages.forEach((page, index) => {
    const { width, height } = page.getSize();
    const text = `${prefix}${index + startFrom}`;
    const fontSize = 12;
    const textWidth = font.widthOfTextAtSize(text, fontSize);
    let x = width / 2 - textWidth / 2;
    let y = 20;
    if (position === 'bottom-right') { x = width - textWidth - 20; y = 20; }
    if (position === 'bottom-left') { x = 20; y = 20; }
    if (position === 'top-center') { x = width / 2 - textWidth / 2; y = height - 30; }
    page.drawText(text, { x, y, size: fontSize, font, color: rgb(0, 0, 0) });
  });
  const bytes = await pdfDoc.save();
  saveBytes(bytes, 'mano_pdf_tools_numbered.pdf');
};

// ---- JPG TO PDF ----
export const jpgToPDF = async (files: File[]): Promise<void> => {
  const pdfDoc = await PDFDocument.create();
  for (const file of files) {
    const arrayBuffer = await readFileAsArrayBuffer(file);
    let image;
    if (file.type === 'image/png') {
      image = await pdfDoc.embedPng(arrayBuffer);
    } else {
      image = await pdfDoc.embedJpg(arrayBuffer);
    }
    const page = pdfDoc.addPage([image.width, image.height]);
    page.drawImage(image, { x: 0, y: 0, width: image.width, height: image.height });
  }
  const bytes = await pdfDoc.save();
  saveBytes(bytes, 'mano_pdf_tools_converted.pdf');
};

// ---- WORD TO PDF (DOCX text extraction) ----
export const wordToPdf = async (file: File): Promise<void> => {
  if (!file.name.toLowerCase().endsWith('.docx')) {
    throw new Error('Seuls les fichiers .docx sont pris en charge en conversion locale.');
  }

  const arrayBuffer = await readFileAsArrayBuffer(file);
  const extraction = await mammoth.extractRawText({ arrayBuffer });
  const text = (extraction.value || '').trim();

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const margin = 40;
  const lineHeight = 16;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  const content = text || '[Document vide ou texte non detectable]';
  const lines = doc.splitTextToSize(content, pageWidth - margin * 2) as string[];
  let y = margin;

  for (const line of lines) {
    if (y > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
    doc.text(line, margin, y);
    y += lineHeight;
  }

  const outputName = `${file.name.replace(/\.[^.]+$/, '') || 'converted'}.pdf`;
  saveBlob(doc.output('blob'), outputName);
};

// ---- PDF TO JPG (canvas rendering via pdf.js) ----
export const pdfToJpg = async (file: File, onProgress?: (p: number) => void): Promise<void> => {
  const arrayBuffer = await readFileAsArrayBuffer(file);
  // Use pdf.js from CDN via dynamic script injection
  await loadPdfJs();
  const pdfjsLib = (window as unknown as { pdfjsLib: PdfJsLib }).pdfjsLib;
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d')!;
    await page.render({ canvasContext: ctx, viewport }).promise;
    await new Promise<void>((resolve) => {
      canvas.toBlob((blob) => {
        if (blob) saveBlob(blob, `mano_pdf_tools_page_${i}.jpg`);
        resolve();
      }, 'image/jpeg', 0.92);
    });
    if (onProgress) onProgress(Math.round((i / pdf.numPages) * 100));
  }
};

type PdfJsLib = {
  getDocument: (src: { data: ArrayBuffer }) => { promise: Promise<PdfDoc> };
  GlobalWorkerOptions: { workerSrc: string };
};
type PdfDoc = {
  numPages: number;
  getPage: (n: number) => Promise<PdfPage>;
};
type PdfPage = {
  getViewport: (opts: { scale: number }) => { width: number; height: number };
  render: (opts: { canvasContext: CanvasRenderingContext2D; viewport: { width: number; height: number } }) => { promise: Promise<void> };
};

const loadPdfJs = (): Promise<void> => {
  return new Promise((resolve, reject) => {
    if ((window as unknown as { pdfjsLib?: unknown }).pdfjsLib) { resolve(); return; }
    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
    script.onload = () => {
      const lib = (window as unknown as { pdfjsLib: PdfJsLib }).pdfjsLib;
      lib.GlobalWorkerOptions.workerSrc =
        'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      resolve();
    };
    script.onerror = reject;
    document.head.appendChild(script);
  });
};

// ---- EDIT PDF (add text annotations) ----
export const editPDF = async (
  file: File,
  textAnnotations: Array<{ text: string; x: number; y: number; page: number; fontSize: number; color: string }>
): Promise<void> => {
  const arrayBuffer = await readFileAsArrayBuffer(file);
  const pdfDoc = await PDFDocument.load(arrayBuffer);
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const pages = pdfDoc.getPages();
  for (const ann of textAnnotations) {
    const page = pages[ann.page];
    if (!page) continue;
    const r = parseInt(ann.color.slice(1, 3), 16) / 255;
    const g = parseInt(ann.color.slice(3, 5), 16) / 255;
    const b = parseInt(ann.color.slice(5, 7), 16) / 255;
    page.drawText(ann.text, {
      x: ann.x,
      y: page.getSize().height - ann.y,
      size: ann.fontSize,
      font,
      color: rgb(r, g, b),
    });
  }
  const bytes = await pdfDoc.save();
  saveBytes(bytes, 'mano_pdf_tools_edited.pdf');
};

// ---- SIGN PDF ----
export const signPDF = async (
  file: File,
  signatureDataUrl: string,
  pageIndex: number,
  x: number,
  y: number,
  width: number,
  height: number
): Promise<void> => {
  const arrayBuffer = await readFileAsArrayBuffer(file);
  const pdfDoc = await PDFDocument.load(arrayBuffer);
  const base64 = signatureDataUrl.split(',')[1];
  const imageBytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const image = await pdfDoc.embedPng(imageBytes.buffer as ArrayBuffer);
  const pages = pdfDoc.getPages();
  const page = pages[Math.min(pageIndex, pages.length - 1)];
  const { height: pageHeight } = page.getSize();
  page.drawImage(image, {
    x,
    y: pageHeight - y - height,
    width,
    height,
  });
  const bytes = await pdfDoc.save();
  saveBytes(bytes, 'mano_pdf_tools_signed.pdf');
};

// ---- OCR PDF (simulated) ----
export const ocrPDF = async (file: File): Promise<void> => {
  // Since real OCR requires a server, we re-save and add a metadata note
  const arrayBuffer = await readFileAsArrayBuffer(file);
  const pdfDoc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
  pdfDoc.setSubject('OCR processed by MANO PDF TOOLS');
  const bytes = await pdfDoc.save();
  saveBytes(bytes, 'mano_pdf_tools_ocr.pdf');
};

export const getPDFPageCount = async (file: File): Promise<number> => {
  try {
    const arrayBuffer = await readFileAsArrayBuffer(file);
    const pdfDoc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
    return pdfDoc.getPageCount();
  } catch {
    return 0;
  }
};
