import type { ArtFormat, InfographicSlide } from '@shared/types';

export interface StudioRouteState {
  view: 'studio' | 'gallery';
  slideId: string;
  format: ArtFormat;
}

export function matchSlideToken(slides: InfographicSlide[], token: string | null | undefined): InfographicSlide | undefined {
  const raw = (token ?? '').trim().toLowerCase().replace(/^#\/?/, '');
  if (!raw) return undefined;
  return slides.find(
    (s) =>
      s.slug.toLowerCase() === raw ||
      s.id.toLowerCase() === raw ||
      String(s.order) === raw ||
      String(s.order).padStart(2, '0') === raw,
  );
}

export function resolveRouteFromUrl(
  slides: InfographicSlide[],
  search: string,
  hash = '',
): StudioRouteState {
  const params = new URLSearchParams(search);
  const view: 'studio' | 'gallery' = params.get('view') === 'gallery' ? 'gallery' : 'studio';
  const format: ArtFormat = params.get('format') === 'discord' ? 'discord' : 'instagram';

  const matched =
    matchSlideToken(slides, params.get('slide')) ??
    matchSlideToken(slides, hash);

  return {
    view,
    slideId: matched?.id ?? slides[0]?.id ?? 'panorama',
    format,
  };
}

export function buildStudioUrl(
  baseHref: string,
  state: {
    view?: 'studio' | 'gallery';
    slide?: Pick<InfographicSlide, 'id' | 'slug'>;
    format?: ArtFormat;
    preserveTheme?: boolean;
  },
): string {
  const url = new URL(baseHref);
  const prevTheme = state.preserveTheme ? url.searchParams.get('theme') : null;
  url.search = '';
  url.hash = '';

  const view = state.view ?? 'studio';
  if (view === 'gallery') {
    url.searchParams.set('view', 'gallery');
  } else if (state.slide) {
    url.searchParams.set('slide', state.slide.slug || state.slide.id);
  }

  if (state.format === 'discord') {
    url.searchParams.set('format', 'discord');
  }

  if (prevTheme) {
    url.searchParams.set('theme', prevTheme);
  }

  return url.toString();
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback below
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
