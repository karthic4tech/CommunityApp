import { describe, expect, it } from 'vitest';
import { isSafeYouTubeThumbnail, newsVideoSlug, parseYouTubeUrl } from './news-video.utils';

describe('parseYouTubeUrl', () => {
  const id = 'abcdefghijk';

  it.each([
    `https://www.youtube.com/watch?v=${id}`,
    `https://youtube.com/watch?feature=share&v=${id}&t=20`,
    `https://youtu.be/${id}?si=123`,
    `https://youtube.com/shorts/${id}?feature=share`,
    `https://www.youtube.com/embed/${id}?rel=0`,
    `https://www.youtube.com/live/${id}?foo=bar`,
  ])('parses supported URL %s', (url) => {
    expect(parseYouTubeUrl(url)).toEqual({
      videoId: id,
      canonicalUrl: `https://www.youtube.com/watch?v=${id}`,
      embedUrl: `https://www.youtube-nocookie.com/embed/${id}`,
      thumbnailUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    });
  });

  it.each([
    'javascript:alert(1)',
    'https://youtube.com.evil.test/watch?v=abcdefghijk',
    'https://evil.test/watch?v=abcdefghijk',
    'http://youtube.com/watch?v=abcdefghijk',
    'https://youtube.com/watch?v=short',
    'https://user:pass@youtube.com/watch?v=abcdefghijk',
    'https://youtube.com:443/watch?v=abcdefghijk',
    '<iframe src="https://youtube.com/embed/abcdefghijk"></iframe>',
  ])('rejects invalid or unsafe URL %s', (url) => {
    expect(parseYouTubeUrl(url)).toBeNull();
  });
});

describe('news video URL helpers', () => {
  it('creates a title-based unique slug', () => {
    expect(newsVideoSlug('Temple Festival 2026!', '123e4567-e89b-42d3-a456-426614174000')).toBe(
      'temple-festival-2026-123e4567-e89b-42d3-a456-426614174000',
    );
  });

  it('allows only HTTPS YouTube thumbnail hosts', () => {
    expect(isSafeYouTubeThumbnail('https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg')).toBe(true);
    expect(isSafeYouTubeThumbnail('https://img.youtube.com/vi/abcdefghijk/0.jpg')).toBe(true);
    expect(isSafeYouTubeThumbnail('https://attacker.test/image.jpg')).toBe(false);
    expect(isSafeYouTubeThumbnail('http://i.ytimg.com/image.jpg')).toBe(false);
  });
});
