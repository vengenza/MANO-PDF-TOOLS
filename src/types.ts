export type ToolId =
  | 'merge'
  | 'split'
  | 'compress'
  | 'pdf-to-word'
  | 'word-to-pdf'
  | 'pdf-to-powerpoint'
  | 'powerpoint-to-pdf'
  | 'pdf-to-excel'
  | 'excel-to-pdf'
  | 'pdf-to-jpg'
  | 'jpg-to-pdf'
  | 'remove-background'
  | 'edit'
  | 'watermark'
  | 'rotate'
  | 'unlock'
  | 'protect'
  | 'organize'
  | 'repair'
  | 'page-numbers'
  | 'sign'
  | 'ocr';

export interface Tool {
  id: ToolId;
  name: string;
  description: string;
  icon: string;
  color: string;
  bgColor: string;
  borderColor: string;
  category: 'organize' | 'convert-from' | 'convert-to' | 'edit' | 'security' | 'image';
  accepts: string;
  acceptsLabel: string;
  requiresServer?: boolean;
}

export interface UploadedFile {
  file: File;
  id: string;
  preview?: string;
  pages?: number;
}

export type AppView = 'home' | 'tool';
