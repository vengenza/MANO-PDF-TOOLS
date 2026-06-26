import React, { useCallback, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { Tool, UploadedFile } from '../types';
import { Locale, getText } from '../i18n';

interface FileDropzoneProps {
  locale: Locale;
  tool: Tool;
  onFilesAdded: (files: UploadedFile[]) => void;
  multiple?: boolean;
  uploadedFiles: UploadedFile[];
  onRemoveFile: (id: string) => void;
}

const FileDropzone: React.FC<FileDropzoneProps> = ({
  locale,
  tool,
  onFilesAdded,
  multiple = false,
  uploadedFiles,
  onRemoveFile,
}) => {
  const [dragOver, setDragOver] = useState(false);

  const onDrop = useCallback(
    (acceptedFiles: File[]) => {
      const newFiles: UploadedFile[] = acceptedFiles.map((file) => ({
        file,
        id: Math.random().toString(36).slice(2),
        preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined,
      }));
      onFilesAdded(newFiles);
      setDragOver(false);
    },
    [onFilesAdded]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: tool.accepts.split(',').reduce(
      (acc, ext) => {
        const trimmed = ext.trim();
        const mimeMap: Record<string, string> = {
          '.pdf': 'application/pdf',
          '.doc': 'application/msword',
          '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          '.xls': 'application/vnd.ms-excel',
          '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          '.ppt': 'application/vnd.ms-powerpoint',
          '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          '.jpg': 'image/jpeg',
          '.jpeg': 'image/jpeg',
          '.png': 'image/png',
          '.gif': 'image/gif',
          '.bmp': 'image/bmp',
          '.webp': 'image/webp',
        };
        const mime = mimeMap[trimmed];
        if (mime) acc[mime] = [trimmed];
        return acc;
      },
      {} as Record<string, string[]>
    ),
    multiple,
    onDragEnter: () => setDragOver(true),
    onDragLeave: () => setDragOver(false),
  });

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="w-full">
      {/* Drop Zone */}
      <div
        {...getRootProps()}
        className={`relative border-2 border-dashed rounded-2xl p-12 text-center cursor-pointer transition-all duration-200 ${
          isDragActive || dragOver
            ? 'border-red-500 bg-red-50 scale-[1.01]'
            : 'border-gray-300 bg-white hover:border-red-400 hover:bg-red-50'
        }`}
      >
        <input {...getInputProps()} />
        <div className="flex flex-col items-center gap-4">
          <div
            className={`text-6xl transition-transform duration-200 ${
              isDragActive ? 'scale-110' : ''
            }`}
          >
            {isDragActive ? '📂' : tool.icon}
          </div>
          <div>
            <p className="text-lg font-semibold text-gray-700">
              {isDragActive
                ? (locale === 'en' ? 'Drop your files here...' : locale === 'ar' ? 'أفلت ملفاتك هنا...' : 'Déposez vos fichiers ici...')
                : (locale === 'en'
                    ? `Select ${multiple ? 'files' : 'a file'} ${tool.acceptsLabel}`
                    : locale === 'ar'
                      ? `اختر ${multiple ? 'ملفات' : 'ملفًا'} ${tool.acceptsLabel}`
                      : `Sélectionnez ${multiple ? 'des fichiers' : 'un fichier'} ${tool.acceptsLabel}`)}
            </p>
            <p className="text-sm text-gray-500 mt-1">
              {locale === 'en'
                ? `or drag and drop ${multiple ? 'your files' : 'your file'} here`
                : locale === 'ar'
                  ? `أو اسحب وأفلت ${multiple ? 'ملفاتك' : 'ملفك'} هنا`
                  : `ou glissez-déposez ${multiple ? 'vos fichiers' : 'votre fichier'} ici`}
            </p>
          </div>
          <button
            type="button"
            className="px-6 py-2.5 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-lg transition-colors text-sm shadow-sm"
          >
            + {locale === 'en' ? `Select ${multiple ? 'files' : 'a file'}` : locale === 'ar' ? `اختيار ${multiple ? 'ملفات' : 'ملف'}` : `Sélectionner ${multiple ? 'des fichiers' : 'un fichier'}`}
          </button>
          <p className="text-xs text-gray-400">
            {locale === 'en' ? 'Accepted formats:' : locale === 'ar' ? 'النسق المقبول:' : 'Formats acceptés :'} {tool.accepts.toUpperCase().replace(/\./g, '').replace(/,/g, ', ')}
          </p>
        </div>
      </div>

      {/* File List */}
      {uploadedFiles.length > 0 && (
        <div className="mt-4 space-y-2">
          {uploadedFiles.map((uf) => (
            <div
              key={uf.id}
              className="flex items-center gap-3 p-3 bg-white rounded-xl border border-gray-200 shadow-sm"
            >
              {uf.preview ? (
                <img
                  src={uf.preview}
                  alt={uf.file.name}
                  className="w-10 h-10 object-cover rounded-lg"
                />
              ) : (
                <div className="w-10 h-10 bg-red-100 rounded-lg flex items-center justify-center text-red-600 font-bold text-xs flex-shrink-0">
                  PDF
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-800 truncate">{uf.file.name}</p>
                <p className="text-xs text-gray-400">{formatSize(uf.file.size)}</p>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveFile(uf.id);
                }}
                className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          ))}

          {/* Add more files */}
          {multiple && (
            <div
              {...getRootProps()}
              className="flex items-center gap-2 p-3 border border-dashed border-gray-300 rounded-xl text-sm text-gray-500 hover:text-red-600 hover:border-red-400 cursor-pointer transition-colors hover:bg-red-50"
            >
              <input {...getInputProps()} />
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              <span>{locale === 'en' ? 'Add more files' : locale === 'ar' ? 'إضافة ملفات أخرى' : 'Ajouter d\'autres fichiers'}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default FileDropzone;
