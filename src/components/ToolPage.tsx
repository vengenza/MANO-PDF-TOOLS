/* cSpell:disable */
import React, { useState, useRef } from 'react';
import { Tool, UploadedFile } from '../types';
import FileDropzone from './FileDropzone';
import { Locale } from '../i18n';
import {
  mergePDFs, splitPDF, compressPDF, rotatePDF, watermarkPDF,
  protectPDF, unlockPDF, organizePDF, repairPDF, addPageNumbers,
  jpgToPDF, pdfToJpg, editPDF, signPDF, wordToPdf, getPDFPageCount,
} from '../pdfUtils';
import { removeBackground } from '../imageUtils.ts';
import { convertOfficeToPdf, convertPdfToWord, runPdfOcr } from '../serverConversionUtils';
import { getText, getToolText } from '../i18n';
import { isToolDisabledBecauseServerMissing } from '../toolAvailability';

interface ToolPageProps {
  locale: Locale;
  tool: Tool;
  onBack: () => void;
}

type Status = 'idle' | 'processing' | 'done' | 'error';

const ToolPage: React.FC<ToolPageProps> = ({ locale, tool, onBack }) => {
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [status, setStatus] = useState<Status>('idle');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [pageCount, setPageCount] = useState(0);

  // Tool-specific states
  const [splitMode, setSplitMode] = useState<'all' | 'range'>('all');
  const [splitRanges, setSplitRanges] = useState('');
  const [compressQuality, setCompressQuality] = useState<'low' | 'medium' | 'high'>('medium');
  const [rotateAngle, setRotateAngle] = useState<90 | 180 | 270>(90);
  const [watermarkText, setWatermarkText] = useState('CONFIDENTIEL');
  const [watermarkOpacity, setWatermarkOpacity] = useState(0.3);
  const [watermarkColor, setWatermarkColor] = useState('#ff0000');
  const [watermarkFontSize, setWatermarkFontSize] = useState(48);
  const [protectPassword, setProtectPassword] = useState('');
  const [pageNumberPos, setPageNumberPos] = useState<'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-center'>('bottom-center');
  const [pageNumberStart, setPageNumberStart] = useState(1);
  const [pageNumberPrefix, setPageNumberPrefix] = useState('');
  const [organizeOrder, setOrganizeOrder] = useState<number[]>([]);
  const [editText, setEditText] = useState('');
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [resultFilename, setResultFilename] = useState('');
  const isServerOnly = isToolDisabledBecauseServerMissing(tool) && tool.id !== 'remove-background';
  const [editFontSize, setEditFontSize] = useState(14);
  const [editColor, setEditColor] = useState('#000000');
  const [editPosX, setEditPosX] = useState(50);
  const [editPosY, setEditPosY] = useState(50);
  const tr = (fr: string, en: string, ar?: string) => (locale === 'en' ? en : locale === 'ar' ? (ar ?? fr) : fr);
  const localizedTool = getToolText(locale, tool);

  // Signature canvas
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [lastPos, setLastPos] = useState({ x: 0, y: 0 });
  const [hasSignature, setHasSignature] = useState(false);

  const isMultiple = tool.id === 'merge' || tool.id === 'jpg-to-pdf';

  const handleFilesAdded = async (newFiles: UploadedFile[]) => {
    setFiles((prev) => isMultiple ? [...prev, ...newFiles] : newFiles);
    setStatus('idle');
    setError('');
    if (newFiles[0] && newFiles[0].file.type === 'application/pdf') {
      const count = await getPDFPageCount(newFiles[0].file);
      setPageCount(count);
      setOrganizeOrder(Array.from({ length: count }, (_, i) => i));
    }
  };

  const handleRemoveFile = (id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const handleProcess = async () => {
    if (files.length === 0) {
      setError(tr('Veuillez sélectionner au moins un fichier.', 'Please select at least one file.', 'يرجى اختيار ملف واحد على الأقل.'));
      return;
    }
    if (isServerOnly) {
      setError(tr('Cette fonctionnalité nécessite une API backend. Configurez VITE_API_URL et activez VITE_ENABLE_SERVER_TOOLS.', 'This feature requires a backend API. Configure VITE_API_URL and enable VITE_ENABLE_SERVER_TOOLS.', 'تتطلب هذه الميزة واجهة برمجة خلفية. قم بإعداد VITE_API_URL وتفعيل VITE_ENABLE_SERVER_TOOLS.'));
      setStatus('error');
      return;
    }
    setStatus('processing');
    setProgress(0);
    setError('');

    try {
      const file = files[0].file;
      const allFiles = files.map((f) => f.file);

      switch (tool.id) {
        case 'merge':
          if (files.length < 2) throw new Error(tr('Sélectionnez au moins 2 fichiers PDF.', 'Select at least 2 PDF files.', 'اختر ملفي PDF على الأقل.'));
          setProgress(30);
          await mergePDFs(allFiles);
          break;

        case 'split':
          setProgress(30);
          await splitPDF(file, splitMode, splitRanges || undefined);
          break;

        case 'compress':
          setProgress(30);
          await compressPDF(file, compressQuality);
          break;

        case 'rotate':
          setProgress(30);
          await rotatePDF(file, rotateAngle);
          break;

        case 'watermark':
          if (!watermarkText.trim()) throw new Error(tr('Entrez un texte de filigrane.', 'Enter watermark text.', 'أدخل نص العلامة المائية.'));
          setProgress(30);
          await watermarkPDF(file, watermarkText, watermarkOpacity, watermarkColor, watermarkFontSize);
          break;

        case 'protect':
          if (!protectPassword.trim()) throw new Error(tr('Entrez un mot de passe.', 'Enter a password.', 'أدخل كلمة مرور.'));
          setProgress(30);
          await protectPDF(file, protectPassword);
          break;

        case 'unlock':
          setProgress(30);
          await unlockPDF(file);
          break;

        case 'organize':
          setProgress(30);
          await organizePDF(file, organizeOrder);
          break;

        case 'repair':
          setProgress(30);
          await repairPDF(file);
          break;

        case 'page-numbers':
          setProgress(30);
          await addPageNumbers(file, pageNumberPos, pageNumberStart, pageNumberPrefix);
          break;

        case 'jpg-to-pdf':
          setProgress(30);
          await jpgToPDF(allFiles);
          break;

        case 'pdf-to-jpg':
          await pdfToJpg(file, (p) => setProgress(p));
          break;

        case 'remove-background':
          if (!file.type.startsWith('image/')) throw new Error(tr('Le fichier doit être une image JPG ou PNG.', 'The file must be a JPG or PNG image.', 'يجب أن يكون الملف صورة JPG أو PNG.'));
          setProgress(30);
          const blob = await removeBackground(file);
          const outputName = `${file.name.replace(/\.[^.]+$/, '')}_transparent.png`;
          setResultUrl(URL.createObjectURL(blob));
          setResultFilename(outputName);
          break;

        case 'edit':
          if (!editText.trim()) throw new Error(tr('Entrez du texte à ajouter.', 'Enter text to add.', 'أدخل النص المراد إضافته.'));
          setProgress(30);
          await editPDF(file, [
            { text: editText, x: editPosX, y: editPosY, page: 0, fontSize: editFontSize, color: editColor },
          ]);
          break;

        case 'sign':
          if (!hasSignature) throw new Error(tr('Veuillez dessiner votre signature.', 'Please draw your signature.', 'يرجى رسم توقيعك.'));
          setProgress(30);
          const canvas = canvasRef.current!;
          const dataUrl = canvas.toDataURL('image/png');
          await signPDF(file, dataUrl, 0, 50, 100, 200, 80);
          break;

        case 'ocr':
          setProgress(30);
          await runPdfOcr(file);
          break;

        case 'pdf-to-word':
          setProgress(30);
          await convertPdfToWord(file, { forceOcr: true });
          break;

        case 'pdf-to-powerpoint':
        case 'pdf-to-excel':
          // Simulate processing – these require server-side conversion
          setProgress(30);
          await new Promise((r) => setTimeout(r, 1200));
          setProgress(70);
          await new Promise((r) => setTimeout(r, 800));
          throw new Error(tr('La conversion de format nécessite un traitement serveur. Cette fonctionnalité est disponible dans la version Premium.', 'Format conversion requires server-side processing. This feature is available in the Premium version.', 'يتطلب تحويل التنسيق معالجة على الخادم. هذه الميزة متاحة في النسخة المدفوعة.'));

        case 'word-to-pdf':
          setProgress(30);
          await wordToPdf(file);
          break;

        case 'powerpoint-to-pdf':
          setProgress(30);
          await convertOfficeToPdf(file, 'powerpoint-to-pdf');
          break;

        case 'excel-to-pdf':
          setProgress(30);
          await convertOfficeToPdf(file, 'excel-to-pdf');
          break;

        default:
          setProgress(30);
          await repairPDF(file);
      }

      setProgress(100);
      setStatus('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Une erreur est survenue.', 'An error occurred.', 'حدث خطأ.'));
      setStatus('error');
    }
  };

  const handleReset = () => {
    setFiles([]);
    setStatus('idle');
    setProgress(0);
    setError('');
    setHasSignature(false);
    if (canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    }
    if (resultUrl) {
      URL.revokeObjectURL(resultUrl);
      setResultUrl(null);
      setResultFilename('');
    }
  };

  // Signature drawing
  const getPos = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    if ('touches' in e) {
      return {
        x: e.touches[0].clientX - rect.left,
        y: e.touches[0].clientY - rect.top,
      };
    }
    return { x: (e as React.MouseEvent).clientX - rect.left, y: (e as React.MouseEvent).clientY - rect.top };
  };

  const startDraw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    setIsDrawing(true);
    setLastPos(getPos(e));
  };
  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    e.preventDefault();
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const pos = getPos(e);
    ctx.beginPath();
    ctx.moveTo(lastPos.x, lastPos.y);
    ctx.lineTo(pos.x, pos.y);
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.stroke();
    setLastPos(pos);
    setHasSignature(true);
  };
  const stopDraw = () => setIsDrawing(false);

  const clearSignature = () => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasSignature(false);
  };

  const movePageUp = (idx: number) => {
    if (idx === 0) return;
    const arr = [...organizeOrder];
    [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
    setOrganizeOrder(arr);
  };
  const movePageDown = (idx: number) => {
    if (idx === organizeOrder.length - 1) return;
    const arr = [...organizeOrder];
    [arr[idx], arr[idx + 1]] = [arr[idx + 1], arr[idx]];
    setOrganizeOrder(arr);
  };
  const removePage = (idx: number) => {
    setOrganizeOrder((prev) => prev.filter((_, i) => i !== idx));
  };

  const getButtonLabel = () => {
    switch (tool.id) {
      case 'merge': return locale === 'en' ? '🔗 Merge PDFs' : locale === 'ar' ? '🔗 دمج ملفات PDF' : '🔗 Fusionner les PDFs';
      case 'split': return locale === 'en' ? '✂️ Split PDF' : locale === 'ar' ? '✂️ تقسيم PDF' : '✂️ Diviser le PDF';
      case 'compress': return locale === 'en' ? '🗜️ Compress PDF' : locale === 'ar' ? '🗜️ ضغط PDF' : '🗜️ Compresser le PDF';
      case 'rotate': return locale === 'en' ? '🔄 Rotate PDF' : locale === 'ar' ? '🔄 تدوير PDF' : '🔄 Pivoter le PDF';
      case 'watermark': return locale === 'en' ? '🔏 Apply watermark' : locale === 'ar' ? '🔏 تطبيق علامة مائية' : '🔏 Appliquer le filigrane';
      case 'protect': return locale === 'en' ? '🔒 Protect PDF' : locale === 'ar' ? '🔒 حماية PDF' : '🔒 Protéger le PDF';
      case 'unlock': return locale === 'en' ? '🔓 Unlock PDF' : locale === 'ar' ? '🔓 فتح PDF' : '🔓 Déverrouiller le PDF';
      case 'organize': return locale === 'en' ? '📑 Save organization' : locale === 'ar' ? '📑 حفظ الترتيب' : '📑 Enregistrer l\'organisation';
      case 'repair': return locale === 'en' ? '🛠️ Repair PDF' : locale === 'ar' ? '🛠️ إصلاح PDF' : '🛠️ Réparer le PDF';
      case 'page-numbers': return locale === 'en' ? '🔢 Add page numbers' : locale === 'ar' ? '🔢 إضافة أرقام الصفحات' : '🔢 Ajouter les numéros';
      case 'jpg-to-pdf': return locale === 'en' ? '📸 Convert to PDF' : locale === 'ar' ? '📸 تحويل إلى PDF' : '📸 Convertir en PDF';
      case 'pdf-to-jpg': return locale === 'en' ? '🖼️ Convert to JPG' : locale === 'ar' ? '🖼️ تحويل إلى JPG' : '🖼️ Convertir en JPG';
      case 'remove-background': return locale === 'en' ? '🖼️ Remove background' : locale === 'ar' ? '🖼️ إزالة الخلفية' : '🖼️ Supprimer l\'arrière-plan';
      case 'edit': return locale === 'en' ? '✏️ Apply edits' : locale === 'ar' ? '✏️ تطبيق التعديلات' : '✏️ Appliquer les modifications';
      case 'sign': return locale === 'en' ? '✍️ Sign PDF' : locale === 'ar' ? '✍️ توقيع PDF' : '✍️ Signer le PDF';
      case 'ocr': return locale === 'en' ? '🔍 Apply OCR' : locale === 'ar' ? '🔍 تطبيق OCR' : '🔍 Appliquer l\'OCR';
      default: return locale === 'en' ? '⚡ Convert' : locale === 'ar' ? '⚡ تحويل' : '⚡ Convertir';
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Tool Header */}
      <div className={`${tool.bgColor} border-b ${tool.borderColor} py-8 px-4`}>
        <div className="max-w-4xl mx-auto">
          <button
            onClick={onBack}
            className="flex items-center gap-2 text-sm text-gray-600 hover:text-red-600 mb-4 transition-colors group"
          >
            <svg className="w-4 h-4 group-hover:-translate-x-1 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            {getText(locale, 'backToTools') as string}
          </button>
          <div className="flex items-center gap-4">
            <div className="text-5xl">{tool.icon}</div>
            <div>
              <h1 className={`text-2xl font-bold ${tool.color}`}>{localizedTool.name}</h1>
              <p className="text-gray-600 text-sm mt-0.5">{localizedTool.description}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Main content */}
      <main className="max-w-4xl mx-auto px-4 py-8">
        {status === 'done' ? (
          // Success state
          <div className="bg-white rounded-2xl border border-green-200 p-10 text-center shadow-sm">
            <div className="text-6xl mb-4">✅</div>
            <h2 className="text-2xl font-bold text-gray-800 mb-2">{getText(locale, 'ready') as string}</h2>
            {resultUrl ? (
              <>
                <p className="text-gray-500 mb-6">{locale === 'en' ? 'Your image with a transparent background is ready. Download it below.' : locale === 'ar' ? 'صورتك ذات الخلفية الشفافة جاهزة. حمّلها أدناه.' : 'Votre image avec fond transparent est prête. Téléchargez-la ci-dessous.'}</p>
                <div className="mx-auto max-w-xl overflow-hidden rounded-3xl border border-gray-200 shadow-sm">
                  <img src={resultUrl} alt="Résultat" className="w-full object-contain bg-white" />
                </div>
                <div className="flex flex-col sm:flex-row gap-3 justify-center mt-6">
                  <a
                    href={resultUrl}
                    download={resultFilename}
                    className="px-6 py-2.5 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-lg transition-colors"
                  >
                    {locale === 'en' ? 'Download PNG' : locale === 'ar' ? 'تنزيل PNG' : 'Télécharger le PNG'}
                  </a>
                  <button
                    onClick={handleReset}
                    className="px-6 py-2.5 border border-gray-300 text-gray-700 font-semibold rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    {locale === 'en' ? 'Process another image' : locale === 'ar' ? 'معالجة صورة أخرى' : 'Traiter une autre image'}
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-gray-500 mb-6">{locale === 'en' ? 'Your file has been processed successfully and the download started automatically.' : locale === 'ar' ? 'تمت معالجة ملفك بنجاح وبدأ التنزيل تلقائيًا.' : 'Votre fichier a été traité avec succès et le téléchargement a démarré automatiquement.'}</p>
                <div className="flex flex-col sm:flex-row gap-3 justify-center">
                  <button
                    onClick={handleReset}
                    className="px-6 py-2.5 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-lg transition-colors"
                  >
                    {getText(locale, 'anotherFile') as string}
                  </button>
                  <button
                    onClick={onBack}
                    className="px-6 py-2.5 border border-gray-300 text-gray-700 font-semibold rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    {getText(locale, 'backHome') as string}
                  </button>
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {/* Dropzone */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
              <FileDropzone
                locale={locale}
                tool={tool}
                onFilesAdded={handleFilesAdded}
                multiple={isMultiple}
                uploadedFiles={files}
                onRemoveFile={handleRemoveFile}
              />
            </div>

            {/* Tool-specific Options */}
            {files.length > 0 && (
              <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
                <h2 className="text-lg font-bold text-gray-800 mb-4">⚙️ {locale === 'en' ? 'Options' : locale === 'ar' ? 'الخيارات' : 'Options'}</h2>

                {/* SPLIT options */}
                {tool.id === 'split' && (
                  <div className="space-y-4">
                    <div className="flex gap-3">
                      {(['all', 'range'] as const).map((m) => (
                        <button
                          key={m}
                          onClick={() => setSplitMode(m)}
                          className={`flex-1 py-2.5 px-4 rounded-lg border text-sm font-medium transition-colors ${
                            splitMode === m
                              ? `${tool.bgColor} ${tool.borderColor} ${tool.color}`
                              : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                          }`}
                        >
                          {m === 'all' ? tr('📄 Une page par fichier', '📄 One page per file', '📄 صفحة لكل ملف') : tr('📋 Plage de pages', '📋 Page range', '📋 نطاق الصفحات')}
                        </button>
                      ))}
                    </div>
                    {splitMode === 'range' && (
                      <div>
                        <label className="text-sm font-medium text-gray-700 block mb-1">
                          {tr('Plages de pages (ex: 1-3, 5, 7-9)', 'Page ranges (e.g. 1-3, 5, 7-9)', 'نطاقات الصفحات (مثال: 1-3، 5، 7-9)')}
                          {pageCount > 0 && <span className="text-gray-400 ml-1">{tr(`(${pageCount} pages au total)`, `(${pageCount} pages total)`, `(${pageCount} صفحة إجمالاً)`)}</span>}
                        </label>
                        <input
                          type="text"
                          placeholder={tr('ex: 1-3, 5, 7-9', 'e.g. 1-3, 5, 7-9', 'مثال: 1-3، 5، 7-9')}
                          value={splitRanges}
                          onChange={(e) => setSplitRanges(e.target.value)}
                          className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* COMPRESS options */}
                {tool.id === 'compress' && (
                  <div>
                    <label className="text-sm font-medium text-gray-700 block mb-2">{tr('Niveau de compression', 'Compression level', 'مستوى الضغط')}</label>
                    <div className="flex gap-3">
                      {(['low', 'medium', 'high'] as const).map((q) => (
                        <button
                          key={q}
                          onClick={() => setCompressQuality(q)}
                          className={`flex-1 py-2.5 px-3 rounded-lg border text-sm font-medium transition-colors ${
                            compressQuality === q
                              ? `${tool.bgColor} ${tool.borderColor} ${tool.color}`
                              : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                          }`}
                        >
                          {q === 'low' ? tr('🔵 Extrême', '🔵 Extreme', '🔵 مرتفع جدًا') : q === 'medium' ? tr('🟡 Recommandé', '🟡 Recommended', '🟡 موصى به') : tr('🟢 Faible', '🟢 Low', '🟢 منخفض')}
                        </button>
                      ))}
                    </div>
                    <p className="text-xs text-gray-400 mt-2">
                      {compressQuality === 'low' ? tr('Compression maximale, qualité réduite.', 'Maximum compression, lower quality.', 'ضغط أقصى وجودة أقل.') :
                       compressQuality === 'medium' ? tr('Bon équilibre entre taille et qualité.', 'Good balance between size and quality.', 'توازن جيد بين الحجم والجودة.') :
                       tr('Compression minimale, haute qualité.', 'Minimal compression, higher quality.', 'ضغط أدنى وجودة أعلى.')}
                    </p>
                  </div>
                )}

                {/* ROTATE options */}
                {tool.id === 'rotate' && (
                  <div>
                    <label className="text-sm font-medium text-gray-700 block mb-2">{tr('Angle de rotation', 'Rotation angle', 'زاوية التدوير')}</label>
                    <div className="flex gap-3">
                      {([90, 180, 270] as const).map((a) => (
                        <button
                          key={a}
                          onClick={() => setRotateAngle(a)}
                          className={`flex-1 py-2.5 px-3 rounded-lg border text-sm font-medium transition-colors ${
                            rotateAngle === a
                              ? `${tool.bgColor} ${tool.borderColor} ${tool.color}`
                              : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                          }`}
                        >
                          {a === 90 ? '↩️ 90°' : a === 180 ? '🔃 180°' : '↪️ 270°'}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* WATERMARK options */}
                {tool.id === 'watermark' && (
                  <div className="space-y-4">
                    <div>
                      <label className="text-sm font-medium text-gray-700 block mb-1">{tr('Texte du filigrane', 'Watermark text', 'نص العلامة المائية')}</label>
                      <input
                        type="text"
                        value={watermarkText}
                        onChange={(e) => setWatermarkText(e.target.value)}
                        className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                        placeholder={tr('Ex: CONFIDENTIEL', 'e.g. CONFIDENTIAL', 'مثال: سري')}
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-4">
                      <div>
                        <label className="text-sm font-medium text-gray-700 block mb-1">{tr('Couleur', 'Color', 'اللون')}</label>
                        <input
                          type="color"
                          value={watermarkColor}
                          onChange={(e) => setWatermarkColor(e.target.value)}
                          className="w-full h-10 rounded-lg border border-gray-300 cursor-pointer"
                        />
                      </div>
                      <div>
                        <label className="text-sm font-medium text-gray-700 block mb-1">
                          {tr('Opacité', 'Opacity', 'الشفافية')}: {Math.round(watermarkOpacity * 100)}%
                        </label>
                        <input
                          type="range"
                          min={0.1}
                          max={1}
                          step={0.05}
                          value={watermarkOpacity}
                          onChange={(e) => setWatermarkOpacity(parseFloat(e.target.value))}
                          className="w-full"
                        />
                      </div>
                      <div>
                        <label className="text-sm font-medium text-gray-700 block mb-1">
                          {tr('Taille', 'Size', 'الحجم')}: {watermarkFontSize}px
                        </label>
                        <input
                          type="range"
                          min={20}
                          max={120}
                          step={4}
                          value={watermarkFontSize}
                          onChange={(e) => setWatermarkFontSize(parseInt(e.target.value))}
                          className="w-full"
                        />
                      </div>
                    </div>
                    {watermarkText && (
                      <div className="bg-gray-50 rounded-lg p-4 text-center border border-gray-200">
                        <p className="text-xs text-gray-400 mb-2">{tr('Aperçu :', 'Preview:', 'معاينة:')}</p>
                        <span
                          style={{
                            color: watermarkColor,
                            opacity: Math.max(watermarkOpacity, 0.3),
                            fontSize: Math.min(watermarkFontSize, 32),
                            transform: 'rotate(-15deg)',
                            display: 'inline-block',
                            fontWeight: 'bold',
                          }}
                        >
                          {watermarkText}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* PROTECT options */}
                {tool.id === 'protect' && (
                  <div>
                    <label className="text-sm font-medium text-gray-700 block mb-1">{tr('Mot de passe', 'Password', 'كلمة المرور')}</label>
                    <input
                      type="password"
                      value={protectPassword}
                      onChange={(e) => setProtectPassword(e.target.value)}
                      className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                      placeholder={tr('Entrez un mot de passe fort', 'Enter a strong password', 'أدخل كلمة مرور قوية')}
                    />
                    <p className="text-xs text-gray-400 mt-1">{tr('Choisissez un mot de passe fort avec lettres, chiffres et symboles.', 'Use a strong password with letters, numbers, and symbols.', 'اختر كلمة مرور قوية تحتوي على أحرف وأرقام ورموز.')}</p>
                  </div>
                )}

                {/* PAGE NUMBERS options */}
                {tool.id === 'page-numbers' && (
                  <div className="space-y-4">
                    <div>
                      <label className="text-sm font-medium text-gray-700 block mb-2">{tr('Position', 'Position', 'الموضع')}</label>
                      <div className="grid grid-cols-2 gap-2">
                        {(['bottom-center', 'bottom-right', 'bottom-left', 'top-center'] as const).map((pos) => (
                          <button
                            key={pos}
                            onClick={() => setPageNumberPos(pos)}
                            className={`py-2 px-3 rounded-lg border text-xs font-medium transition-colors ${
                              pageNumberPos === pos
                                ? `${tool.bgColor} ${tool.borderColor} ${tool.color}`
                                : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                            }`}
                          >
                            {pos === 'bottom-center' ? tr('⬇️ Centre bas', '⬇️ Bottom center', '⬇️ أسفل الوسط') :
                             pos === 'bottom-right' ? tr('↘️ Bas droite', '↘️ Bottom right', '↘️ أسفل اليمين') :
                             pos === 'bottom-left' ? tr('↙️ Bas gauche', '↙️ Bottom left', '↙️ أسفل اليسار') : tr('⬆️ Centre haut', '⬆️ Top center', '⬆️ أعلى الوسط')}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="text-sm font-medium text-gray-700 block mb-1">{tr('Commencer à', 'Start at', 'ابدأ من')}</label>
                        <input
                          type="number"
                          min={1}
                          value={pageNumberStart}
                          onChange={(e) => setPageNumberStart(parseInt(e.target.value) || 1)}
                          className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                        />
                      </div>
                      <div>
                        <label className="text-sm font-medium text-gray-700 block mb-1">{tr('Préfixe (optionnel)', 'Prefix (optional)', 'بادئة (اختياري)')}</label>
                        <input
                          type="text"
                          value={pageNumberPrefix}
                          onChange={(e) => setPageNumberPrefix(e.target.value)}
                          className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                          placeholder={tr('ex: Page ', 'e.g. Page ', 'مثال: صفحة ')}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* ORGANIZE options */}
                {tool.id === 'organize' && organizeOrder.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-sm text-gray-500">{tr('Réorganisez, supprimez ou réordonnez les pages :', 'Reorder, remove, or rearrange pages:', 'أعد ترتيب الصفحات أو احذفها:')}</p>
                    <div className="space-y-1.5 max-h-64 overflow-y-auto">
                      {organizeOrder.map((pageIdx, i) => (
                        <div
                          key={i}
                          className="flex items-center gap-3 p-2.5 bg-gray-50 rounded-lg border border-gray-200"
                        >
                          <span className="w-6 h-6 bg-red-100 text-red-600 rounded text-xs font-bold flex items-center justify-center flex-shrink-0">
                            {pageIdx + 1}
                          </span>
                          <span className="text-sm text-gray-600 flex-1">{tr('Page', 'Page', 'صفحة')} {pageIdx + 1}</span>
                          <div className="flex gap-1">
                            <button onClick={() => movePageUp(i)} disabled={i === 0} className="p-1 hover:text-red-600 disabled:opacity-30">↑</button>
                            <button onClick={() => movePageDown(i)} disabled={i === organizeOrder.length - 1} className="p-1 hover:text-red-600 disabled:opacity-30">↓</button>
                            <button onClick={() => removePage(i)} className="p-1 text-red-400 hover:text-red-600">✕</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* EDIT options */}
                {tool.id === 'edit' && (
                  <div className="space-y-4">
                    <div>
                      <label className="text-sm font-medium text-gray-700 block mb-1">{tr('Texte à ajouter', 'Text to add', 'النص المراد إضافته')}</label>
                      <textarea
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                        rows={3}
                        className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 resize-none"
                        placeholder={tr('Entrez le texte à ajouter sur le PDF...', 'Enter the text to add to the PDF...', 'أدخل النص المراد إضافته إلى PDF...')}
                      />
                    </div>
                    <div className="grid grid-cols-4 gap-3">
                      <div>
                        <label className="text-sm font-medium text-gray-700 block mb-1">{tr('Couleur', 'Color', 'اللون')}</label>
                        <input type="color" value={editColor} onChange={(e) => setEditColor(e.target.value)}
                          className="w-full h-10 rounded-lg border border-gray-300 cursor-pointer" />
                      </div>
                      <div>
                        <label className="text-sm font-medium text-gray-700 block mb-1">{tr('Taille', 'Size', 'الحجم')}: {editFontSize}px</label>
                        <input type="range" min={8} max={72} value={editFontSize} onChange={(e) => setEditFontSize(parseInt(e.target.value))} className="w-full mt-2" />
                      </div>
                      <div>
                        <label className="text-sm font-medium text-gray-700 block mb-1">Pos X: {editPosX}</label>
                        <input type="range" min={0} max={500} value={editPosX} onChange={(e) => setEditPosX(parseInt(e.target.value))} className="w-full mt-2" />
                      </div>
                      <div>
                        <label className="text-sm font-medium text-gray-700 block mb-1">Pos Y: {editPosY}</label>
                        <input type="range" min={0} max={700} value={editPosY} onChange={(e) => setEditPosY(parseInt(e.target.value))} className="w-full mt-2" />
                      </div>
                    </div>
                  </div>
                )}

                {/* SIGN options */}
                {tool.id === 'sign' && (
                  <div className="space-y-3">
                    <p className="text-sm font-medium text-gray-700">{tr('Dessinez votre signature :', 'Draw your signature:', 'ارسم توقيعك:')}</p>
                    <div className="border-2 border-dashed border-gray-300 rounded-xl overflow-hidden bg-white">
                      <canvas
                        ref={canvasRef}
                        width={600}
                        height={150}
                        className="w-full touch-none cursor-crosshair"
                        onMouseDown={startDraw}
                        onMouseMove={draw}
                        onMouseUp={stopDraw}
                        onMouseLeave={stopDraw}
                        onTouchStart={startDraw}
                        onTouchMove={draw}
                        onTouchEnd={stopDraw}
                      />
                    </div>
                    <button
                      onClick={clearSignature}
                      className="text-sm text-red-500 hover:text-red-700 transition-colors"
                    >
                      {tr('🗑️ Effacer la signature', '🗑️ Clear signature', '🗑️ مسح التوقيع')}
                    </button>
                  </div>
                )}

                {/* DEFAULT: no options needed */}
                {['unlock', 'repair', 'jpg-to-pdf', 'pdf-to-jpg', 'ocr',
                  'pdf-to-word', 'pdf-to-powerpoint', 'pdf-to-excel',
                  'word-to-pdf', 'powerpoint-to-pdf', 'excel-to-pdf', 'merge'].includes(tool.id) && (
                  <p className="text-sm text-gray-500">
                    {tool.id === 'merge'
                      ? tr(`${files.length} fichier(s) sélectionné(s). Minimum 2 requis.`, `${files.length} file(s) selected. Minimum 2 required.`, `${files.length} ملف/ملفات محددة. الحد الأدنى 2.`)
                      : isServerOnly
                        ? tr('Activez le backend pour utiliser cette conversion.', 'Enable the backend to use this conversion.', 'فعّل الخادم لاستخدام هذه العملية.')
                        : tr('Aucune option supplémentaire. Cliquez sur le bouton pour traiter.', 'No additional options. Click the button to process.', 'لا توجد خيارات إضافية. انقر على الزر للمعالجة.')}
                  </p>
                )}
              </div>
            )}

            {/* Process Button */}
            {files.length > 0 && status !== 'processing' && (
              <button
                onClick={handleProcess}
                disabled={isServerOnly}
                className={`w-full py-3.5 font-bold rounded-xl transition-all text-base shadow-lg ${isServerOnly ? 'bg-gray-300 text-gray-600 cursor-not-allowed border border-gray-200' : 'bg-red-600 hover:bg-red-700 text-white hover:shadow-xl active:scale-[0.98]'}`}
              >
                {isServerOnly ? tr('Fonctionnalité réservée', 'Feature unavailable', 'ميزة غير متاحة') : getButtonLabel()}
              </button>
            )}

            {/* Server-only notice */}
            {isServerOnly && (
              <div className="rounded-2xl border border-yellow-200 bg-yellow-50 p-4 text-sm text-yellow-700">
                ⚠️ {locale === 'en' ? 'This feature needs a backend API. Set VITE_API_URL and enable VITE_ENABLE_SERVER_TOOLS.' : locale === 'ar' ? 'تتطلب هذه الميزة واجهة خلفية. قم بإعداد VITE_API_URL وتفعيل VITE_ENABLE_SERVER_TOOLS.' : 'Cette fonctionnalité nécessite une API backend. Configurez VITE_API_URL et activez VITE_ENABLE_SERVER_TOOLS.'}
              </div>
            )}

            {/* Processing */}
            {status === 'processing' && (
              <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center shadow-sm">
                <div className="w-16 h-16 border-4 border-red-200 border-t-red-600 rounded-full animate-spin mx-auto mb-4"></div>
                <p className="text-gray-700 font-medium mb-3">{getText(locale, 'processing') as string}</p>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className="bg-red-600 h-2 rounded-full transition-all duration-500"
                    style={{ width: `${progress}%` }}
                  ></div>
                </div>
                <p className="text-sm text-gray-400 mt-2">{progress}%</p>
              </div>
            )}

            {/* Error */}
            {status === 'error' && error && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3">
                <span className="text-red-500 text-xl flex-shrink-0">⚠️</span>
                <div>
                  <p className="text-red-700 font-medium text-sm">{error}</p>
                  <button onClick={handleReset} className="text-xs text-red-500 hover:text-red-700 mt-1 transition-colors">
                    {getText(locale, 'retry') as string}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};

export default ToolPage;
