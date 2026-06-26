import { Tool } from './types';

const serverToolsEnabled = new Set(['remove-background', 'pdf-to-word', 'ocr', 'excel-to-pdf', 'powerpoint-to-pdf']);

const parseBoolEnv = (value?: string): boolean => {
  if (!value) return false;
  return ['true', '1', 'yes', 'on'].includes(value.trim().toLowerCase());
};

const hasApiUrl = Boolean((import.meta.env.VITE_API_URL || '').trim());
const serverToolsFlag = parseBoolEnv(import.meta.env.VITE_ENABLE_SERVER_TOOLS) || hasApiUrl;

export const isToolAvailable = (tool: Tool): boolean => {
  if (tool.id === 'remove-background') return true;
  if (!tool.requiresServer) return true;
  return serverToolsFlag && serverToolsEnabled.has(tool.id);
};

export const isToolDisabledBecauseServerMissing = (tool: Tool): boolean => {
  return tool.requiresServer === true && !isToolAvailable(tool);
};
