export interface CompressedImagePayload {
  name: string;
  mimeType: string;
  data: string;
  previewUrl: string;
}

export async function compressImageFile(file: File): Promise<CompressedImagePayload> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Could not read "${file.name}".`));
    reader.readAsDataURL(file);
  });

  // Only compress larger photos to keep upload payloads fast and well under server/proxy limits
  if (file.size <= 450 * 1024) {
    const commaIdx = rawDataUrl.indexOf(',');
    return {
      name: file.name,
      mimeType: file.type || 'image/jpeg',
      data: commaIdx >= 0 ? rawDataUrl.slice(commaIdx + 1) : rawDataUrl,
      previewUrl: rawDataUrl,
    };
  }

  return new Promise<CompressedImagePayload>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1600;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        const commaIdx = rawDataUrl.indexOf(',');
        resolve({
          name: file.name,
          mimeType: file.type || 'image/jpeg',
          data: commaIdx >= 0 ? rawDataUrl.slice(commaIdx + 1) : rawDataUrl,
          previewUrl: rawDataUrl,
        });
        return;
      }

      ctx.drawImage(img, 0, 0, width, height);
      const compressedUrl = canvas.toDataURL('image/jpeg', 0.82);
      const commaIdx = compressedUrl.indexOf(',');
      resolve({
        name: file.name,
        mimeType: 'image/jpeg',
        data: commaIdx >= 0 ? compressedUrl.slice(commaIdx + 1) : compressedUrl,
        previewUrl: compressedUrl,
      });
    };
    img.onerror = () => {
      const commaIdx = rawDataUrl.indexOf(',');
      resolve({
        name: file.name,
        mimeType: file.type || 'image/jpeg',
        data: commaIdx >= 0 ? rawDataUrl.slice(commaIdx + 1) : rawDataUrl,
        previewUrl: rawDataUrl,
      });
    };
    img.src = rawDataUrl;
  });
}
