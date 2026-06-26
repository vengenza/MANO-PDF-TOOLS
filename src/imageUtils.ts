export const removeBackground = async (file: File): Promise<Blob> => {
  const formData = new FormData();
  formData.append('image', file);

  const apiBaseUrl = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
  const response = await fetch(`${apiBaseUrl}/remove-background`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || 'Impossible de supprimer l\'arrière-plan.');
  }

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('image/')) {
    throw new Error('Le service de suppression d\'arriere-plan n\'est pas configure. Connectez une API backend puis reessayez.');
  }

  return response.blob();
};
