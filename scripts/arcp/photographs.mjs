import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFrontmatter } from '@astrojs/markdown-remark';
import sharp from 'sharp';

export const root = fileURLToPath(new URL('../../', import.meta.url));
export const galleryFile = path.join(root, 'src/data/arcp/gallery.json');
export const photoDirectory = 'src/assets/astrophotography';
export const defaultCredit = 'Arcturus Photography (Prajwal Bhattaram)';
export const formats = new Set(['jpeg', 'png', 'webp', 'tiff']);
export const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const digest = (buffer) => createHash('sha256').update(buffer).digest('hex');

function profileDescription(profile) {
  if (!profile || profile.length < 132) return null;
  const tags = Math.min(profile.readUInt32BE(128), Math.floor((profile.length - 132) / 12));
  for (let index = 0; index < tags; index++) {
    const tag = 132 + index * 12;
    if (profile.toString('ascii', tag, tag + 4) !== 'desc') continue;
    const offset = profile.readUInt32BE(tag + 4);
    const size = profile.readUInt32BE(tag + 8);
    if (size < 12 || offset + size > profile.length) return null;
    const type = profile.toString('ascii', offset, offset + 4);
    if (type === 'desc') {
      const length = profile.readUInt32BE(offset + 8);
      if (length && length <= size - 12) return profile.toString('latin1', offset + 12, offset + 11 + length);
    }
    if (type === 'mluc' && size >= 28 && profile.readUInt32BE(offset + 8) > 0) {
      const length = profile.readUInt32BE(offset + 20);
      const start = profile.readUInt32BE(offset + 24);
      if (length && length % 2 === 0 && start + length <= size) {
        const text = Buffer.from(profile.subarray(offset + start, offset + start + length));
        return text.swap16().toString('utf16le');
      }
    }
  }
  return null;
}

export async function inventory(input) {
  const buffer = await readFile(input);
  const metadata = await sharp(buffer, { failOn: 'error' }).metadata();
  const profile = metadata.icc;
  return {
    buffer,
    metadata,
    source: {
      filename: path.basename(input),
      sha256: digest(buffer),
      width: metadata.width,
      height: metadata.height,
      format: metadata.format,
      orientation: metadata.orientation ?? null,
      bytes: buffer.length,
      icc: profile ? { sha256: digest(profile), description: profileDescription(profile) } : null,
    },
  };
}

function invariant(condition, message) {
  if (!condition) throw new Error(message);
}

const text = (value) => typeof value === 'string' && value.trim() !== '';
const localLink = (value) => typeof value === 'string' && /^\/(?!\/)[^\s]+$/.test(value);
const roles = new Set(['primary', 'revision', 'sequence', 'annotation', 'context']);

export function validateGallery(records) {
  invariant(Array.isArray(records), 'Photo gallery must contain an array of subjects');
  const ids = new Set();
  let featured = false;
  for (const record of records) {
    const { id, title, session, images, captureDate } = record;
    invariant(typeof id === 'string' && idPattern.test(id) && !ids.has(id), `Invalid or duplicate subject ID: ${id}`);
    ids.add(id);
    invariant(text(title), `${id}: title is required`);
    invariant(session === undefined || (typeof session === 'string' && idPattern.test(session)), `${id}: invalid session ID`);
    invariant(record.category === undefined || text(record.category), `${id}: invalid category`);
    invariant(record.draft === undefined || typeof record.draft === 'boolean', `${id}: draft must be boolean`);
    invariant(record.link === undefined || (localLink(record.link) && text(record.linkLabel)), `${id}: use a local link and link label`);
    invariant(!record.linkLabel || record.link, `${id}: link label needs a local link`);
    if (captureDate !== undefined) {
      const date = new Date(captureDate);
      invariant(typeof captureDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(captureDate)
        && Number.isFinite(+date) && date.toISOString().slice(0, 10) === captureDate, `${id}: invalid capture date`);
    }
    invariant(Array.isArray(images) && images.length, `${id}: photographs are required`);
    invariant(images.filter(({ role }) => role === 'primary').length === 1, `${id}: one primary photograph is required`);
    const imageIds = new Set();
    const sequence = new Set();
    for (const photo of images) {
      const key = `${id}/${photo.id}`;
      invariant(typeof photo.id === 'string' && idPattern.test(photo.id) && !imageIds.has(photo.id), `Invalid or duplicate image ID: ${key}`);
      imageIds.add(photo.id);
      invariant(roles.has(photo.role) && text(photo.alt), `${key}: role and alternative text are required`);
      invariant((photo.source?.startsWith(`${photoDirectory}/`) || photo.source?.startsWith('public/images/projects/'))
        && path.posix.normalize(photo.source) === photo.source && !photo.source.includes('\\'), `${key}: invalid source path`);
      invariant(photo.link === undefined || localLink(photo.link), `${key}: invalid source link`);
      invariant(photo.credit === undefined || text(photo.credit), `${key}: invalid credit`);
      invariant(photo.assumeSrgb === undefined || typeof photo.assumeSrgb === 'boolean', `${key}: assumeSrgb must be boolean`);
      if (photo.sequence !== undefined || photo.role === 'sequence') {
        invariant(Number.isInteger(photo.sequence) && photo.sequence > 0 && !sequence.has(photo.sequence)
          && ['primary', 'sequence'].includes(photo.role), `${key}: use a unique positive sequence position`);
        sequence.add(photo.sequence);
      }
      if (photo.role === 'annotation') {
        invariant(images.some((base) => base.id === photo.annotationOf && ['primary', 'revision', 'sequence'].includes(base.role)),
          `${key}: identify which photograph the annotation describes`);
      }
    }
    for (const field of ['feature', 'social']) {
      if (record[field] === undefined) continue;
      invariant(images.some((photo) => photo.id === record[field] && ['primary', 'revision'].includes(photo.role)),
        `${id}: invalid ${field} photograph`);
    }
    if (record.feature && !record.draft) {
      invariant(!featured, 'Only one exhibition photograph may be selected');
      featured = true;
    }
  }
  return records;
}

export async function readGallery() {
  return validateGallery(JSON.parse(await readFile(galleryFile, 'utf8')));
}

export async function getSessions() {
  const directory = path.join(root, 'src/content/astrophotography');
  const files = await readdir(directory, { recursive: true });
  const sessions = new Map();
  for (const filename of files.filter((name) => /\.mdx?$/.test(name))) {
    const source = await readFile(path.join(directory, filename), 'utf8');
    const { frontmatter } = parseFrontmatter(source);
    const id = frontmatter.slug ?? filename.replace(/\.mdx?$/, '').replace(/\/index$/, '');
    sessions.set(id, frontmatter);
  }
  return sessions;
}

export function colourPolicy(photo, input) {
  if (input.metadata.hasProfile) return 'Convert embedded ICC profile to sRGB';
  if (photo.assumeSrgb && input.metadata.space === 'srgb') return 'Treat reviewed untagged RGB source as sRGB';
  throw new Error(`${input.source.filename}: confirm an sRGB interpretation or supply a colour-profiled export`);
}

export function colourImage(buffer) {
  return sharp(buffer, { failOn: 'error' }).autoOrient().withIccProfile('srgb');
}
