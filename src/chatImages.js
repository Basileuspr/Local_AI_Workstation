import { API_BASE, apiUrl } from "./api";
import {codeFence, closesFence} from './markdownTasks';

export function markdownImages(content) {
  const images = new Map();
  let fence = null;
  for (const line of String(content || '').split(/\r?\n/)) {
    if (fence) {if (closesFence(line, fence)) fence = null; continue;}
    fence = codeFence(line); if (fence) continue;
    for (const match of line.replace(/`[^`]+`/g, '').matchAll(/!\[([^\]\n]*)\]\(([^\s)]+)\)/g)) {
      const url = localImageUrl(match[2]);
      if (url) images.set(url, {id:url, url, name:match[1] || 'Inline image'});
    }
  }
  return [...images.values()];
}

export function localImageUrl(value) {
  if (typeof value !== "string") return null;
  if (/^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(value)) return value;
  if (value.startsWith("blob:") && typeof window !== "undefined" && value.startsWith(`blob:${window.location.origin}/`)) return value;
  try {
    const url = new URL(value, API_BASE);
    if (url.origin !== new URL(API_BASE).origin || url.username || url.password) return null;
    const characterAsset = /^\/faces\/character-resources\/files\/[a-f0-9]{64}$/.test(url.pathname);
    const managedImage = /^\/image-manager\/images\/[a-f0-9]{32}\/file$/.test(url.pathname);
    const generatedMedia = /^\/media-generation\/jobs\/[a-f0-9]{32}\/output$/.test(url.pathname);
    if (!characterAsset && !managedImage && !generatedMedia && !/^\/(sessions\/|image-library\/|image-generation\/outputs\/|image-workflows\/|faces\/datasets\/|character-parts\/datasets\/)/.test(url.pathname)) return null;
    url.searchParams.delete("law_token");
    return apiUrl(url.pathname + url.search);
  } catch { return null; }
}

export function chatImage(image, messageId, sessionId, index, resolvedUrl) {
  return { ...image, id: `${messageId}:${image.id || index}`, image_id: image.id, chat_session_id: sessionId, name: image.name || "Chat image", url: resolvedUrl,
    ...(sessionId && image.id && !/^(data:|blob:)/.test(resolvedUrl) ? { session_id: sessionId, message_id: messageId } : {}) };
}
