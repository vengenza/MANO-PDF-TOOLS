import { Tool } from './types';

const serverToolsEnabled = new Set(['remove-background', 'pdf-to-word', 'ocr', 'excel-to-pdf', 'powerpoint-to-pdf']);
const serverToolsFlag = import.meta.env.VITE_ENABLE_SERVER_TOOLS === 'true';

export const isToolAvailable = (tool: Tool): boolean => {
  if (tool.id === 'remove-background') return true;
  if (!tool.requiresServer) return true;
  return serverToolsFlag && serverToolsEnabled.has(tool.id);
};

export const isToolDisabledBecauseServerMissing = (tool: Tool): boolean => {
  return tool.requiresServer === true && !isToolAvailable(tool);
};
