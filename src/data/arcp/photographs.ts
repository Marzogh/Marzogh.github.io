import gallery from './gallery.json';
import derivatives from '../../generated/arcp/index.json';

type Variant = { filename: string; width: number; height: number; purpose: 'display' | 'viewer' | 'social' };
const files = import.meta.glob<string>('../../generated/arcp/*.{jpg,webp}', {
  eager: true,
  import: 'default',
  query: '?url&no-inline',
});
const records = derivatives as Record<string, Record<string, Variant[]>>;

export interface Photograph {
  id: string;
  role: string;
  alt: string;
  label?: string;
  caption?: string;
  credit?: string;
  processing?: string;
  processedDate?: string;
  link?: string;
  sequence?: number;
  annotationOf?: string;
  inline?: boolean;
}

export interface Subject {
  id: string;
  title: string;
  category?: string;
  description?: string;
  captureDate?: string;
  location?: string;
  link?: string;
  linkLabel?: string;
  session?: string;
  feature?: string;
  social?: string;
  draft?: boolean;
  images: Photograph[];
}

export const credit = 'Arcturus Photography (Prajwal Bhattaram)';
export const publishedSubjects: Subject[] = gallery.filter((subject) => records[subject.id]);
export const dateLabel = (date: string | Date) => new Intl.DateTimeFormat('en-AU', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
}).format(new Date(date));
export const primaryPhoto = (subject: Subject) => subject.images.find((photo) => photo.role === 'primary')!;

export function integrationLabel(minutes?: number) {
  if (!minutes || minutes <= 0) return;
  return [minutes >= 60 && `${Math.floor(minutes / 60)}h`, minutes % 60 > 0 && `${minutes % 60}m`].filter(Boolean).join(' ');
}

export function assetsFor(subject: string, revision: string) {
  const variants = records[subject]?.[revision];
  if (!variants) throw new Error(`Missing web assets for ${subject}/${revision}`);
  return variants.map((variant) => {
    const url = files[`../../generated/arcp/${variant.filename}`];
    if (!url) throw new Error(`Missing ArcP derivative ${variant.filename}`);
    return { ...variant, url };
  });
}

export function socialImage(subject: Subject, revision: string) {
  return assetsFor(subject.id, revision).find(({ purpose }) => purpose === 'social')?.url;
}
