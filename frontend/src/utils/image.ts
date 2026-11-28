import api from '../api/client';

/**
 * URL usable in <img src>. Uploaded pictures are served anonymously at /api/files/{id}/image;
 * older records saved the protected download URL (/api/files/{id}), which an <img> cannot load.
 */
export function imageSrc(url?: string | null): string | undefined {
  if (!url) return undefined;
  const legacy = /^\/api\/files\/([0-9a-f-]{36})$/i.exec(url);
  return legacy ? `/api/files/${legacy[1]}/image` : url;
}

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const IMAGE_ACCEPT = IMAGE_TYPES.join(',');

/** Checks type/size; returns an error message or null. */
export function validateImage(file: File): string | null {
  if (!IMAGE_TYPES.includes(file.type)) return 'Chỉ chấp nhận ảnh JPG, PNG hoặc WEBP';
  if (file.size > 5 * 1024 * 1024) return 'Dung lượng ảnh phải nhỏ hơn 5MB';
  return null;
}

/** Uploads a picture and returns its display URL. */
export async function uploadImage(file: File): Promise<string> {
  const formData = new FormData();
  formData.append('file', file);
  const { data } = await api.post<{ id: string; fileUrl: string }>('/files/avatar', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return imageSrc(data.fileUrl) ?? `/api/files/${data.id}/image`;
}
