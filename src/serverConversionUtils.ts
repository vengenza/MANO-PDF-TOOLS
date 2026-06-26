const getApiBaseUrl = (): string => (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');

const parseErrorMessage = async (response: Response, fallback: string): Promise<string> => {
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const payload = await response.json().catch(() => null);
    if (payload && typeof payload.detail === 'string') {
      return payload.detail;
    }
  }

  const text = await response.text().catch(() => '');
  return text || fallback;
};

const triggerDownload = (blob: Blob, fileName: string): void => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
};

const getFilenameFromDisposition = (headerValue: string | null, fallback: string): string => {
  if (!headerValue) return fallback;

  const utf8Match = headerValue.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    return decodeURIComponent(utf8Match[1]);
  }

  const asciiMatch = headerValue.match(/filename="?([^";]+)"?/i);
  if (asciiMatch?.[1]) {
    return asciiMatch[1];
  }

  return fallback;
};

export const convertPdfToWord = async (file: File, options?: { forceOcr?: boolean }): Promise<void> => {
  const formData = new FormData();
  formData.append('pdf', file);
  if (options?.forceOcr) {
    formData.append('force_ocr', 'true');
  }

  const response = await fetch(`${getApiBaseUrl()}/pdf-to-word`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'La conversion PDF vers Word a echoue.'));
  }

  const blob = await response.blob();
  const fallbackName = `${file.name.replace(/\.[^.]+$/, '') || 'converted'}.docx`;
  const fileName = getFilenameFromDisposition(response.headers.get('content-disposition'), fallbackName);
  triggerDownload(blob, fileName);
};

export const runPdfOcr = async (file: File): Promise<void> => {
  const formData = new FormData();
  formData.append('pdf', file);

  const response = await fetch(`${getApiBaseUrl()}/ocr-pdf`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'L\'OCR du PDF a echoue.'));
  }

  const blob = await response.blob();
  const fallbackName = `${file.name.replace(/\.[^.]+$/, '') || 'ocr'}_ocr.txt`;
  const fileName = getFilenameFromDisposition(response.headers.get('content-disposition'), fallbackName);
  triggerDownload(blob, fileName);
};

type OfficeToPdfTarget = 'excel-to-pdf' | 'powerpoint-to-pdf';

export const convertOfficeToPdf = async (file: File, target: OfficeToPdfTarget): Promise<void> => {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('target', target);

  const response = await fetch(`${getApiBaseUrl()}/office-to-pdf`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response, 'La conversion Office vers PDF a echoue.'));
  }

  const blob = await response.blob();
  const fallbackName = `${file.name.replace(/\.[^.]+$/, '') || 'converted'}.pdf`;
  const fileName = getFilenameFromDisposition(response.headers.get('content-disposition'), fallbackName);
  triggerDownload(blob, fileName);
};
