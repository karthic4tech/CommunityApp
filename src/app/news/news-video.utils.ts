import { ParsedYouTubeUrl } from './news-video.models';

const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

export function parseYouTubeUrl(input: string): ParsedYouTubeUrl | null {
  if (typeof input !== 'string' || input.length > 2048) return null;

  try {
    const authority = /^https:\/\/([^/?#]+)/i.exec(input.trim())?.[1] ?? '';
    const url = new URL(input.trim());
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.port ||
      authority.includes(':')
    )
      return null;
    const hostname = url.hostname.toLowerCase();
    const parts = url.pathname.split('/').filter(Boolean);
    let videoId: string | null = null;

    if (hostname === 'youtu.be') {
      videoId = parts[0] ?? null;
    } else if (
      hostname === 'youtube.com' ||
      hostname === 'www.youtube.com' ||
      hostname === 'm.youtube.com'
    ) {
      if (parts.length === 0 || parts[0] === 'watch') {
        videoId = url.searchParams.get('v');
      } else if (['shorts', 'embed', 'live'].includes(parts[0])) {
        videoId = parts[1] ?? null;
      }
    }

    if (!videoId || !VIDEO_ID_PATTERN.test(videoId)) return null;
    return {
      videoId,
      canonicalUrl: `https://www.youtube.com/watch?v=${videoId}`,
      embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}`,
      thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    };
  } catch {
    return null;
  }
}

export function newsVideoSlug(title: string, id: string): string {
  const titlePart = title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\x00-\x7F]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 100)
    .replace(/-+$/g, '');
  const safeId = id.toLowerCase().replace(/[^a-f0-9-]/g, '');
  return `${titlePart || 'news-video'}-${safeId}`;
}

export function isSafeYouTubeThumbnail(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      ['i.ytimg.com', 'img.youtube.com'].includes(url.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}
