import { copyFile, mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { colourImage, colourPolicy, defaultCredit, digest, getSessions, inventory, readGallery, root } from './photographs.mjs';

const generated = path.join(root, 'src/generated/arcp');
const privateDirectory = path.join(root, '.arcp');
const cache = path.join(privateDirectory, 'cache');
const encoder = sharp.versions;
const resizeOptions = { kernel: 'lanczos3', withoutEnlargement: true };
const background = '#191918';

function candidateSettings(input, uses) {
  const { width, height } = input.metadata.autoOrient;
  const longEdge = Math.max(width, height);
  const candidates = new Map();
  const add = (edges, quality) => {
    for (const edge of edges) {
      const size = Math.min(edge, longEdge);
      candidates.set(size, Math.max(quality, candidates.get(size) ?? 0));
    }
  };
  if (uses.gallery) {
    add([320, 480], 85);
    add([640, 960, 1280], 88);
  }
  if (uses.lead) add([640, 960, 1280, 1600, 2048, 2560], 90);
  if (uses.support) add([640, 960, 1280], 88);
  const proposals = [...candidates].sort(([a], [b]) => a - b).map(([edge, quality]) => ({
    purpose: 'display', edge, axis: width >= height ? 'width' : 'height', quality, format: 'webp', ...resizeOptions,
  }));
  proposals.push({
    purpose: 'viewer', edge: Math.min(longEdge, 3840), axis: width >= height ? 'width' : 'height', quality: 94,
    format: 'jpeg', chromaSubsampling: '4:4:4', background, ...resizeOptions,
  });
  if (uses.social) proposals.push({
    purpose: 'social', width: 1200, height: 630, quality: 90, format: 'jpeg',
    chromaSubsampling: '4:4:4', background, ...resizeOptions,
  });
  return proposals;
}

async function encode(input, settings, destination) {
  const image = colourImage(input.buffer);
  if (settings.purpose === 'social') {
    const { data, info } = await image.flatten({ background }).resize({
      width: 1200, height: 630, fit: 'inside', ...resizeOptions,
    }).raw().toBuffer({ resolveWithObject: true });
    const left = Math.floor((1200 - info.width) / 2);
    const top = Math.floor((630 - info.height) / 2);
    await sharp(data, { raw: info }).extend({
      left, right: 1200 - info.width - left, top, bottom: 630 - info.height - top, background,
    }).withIccProfile('srgb').jpeg({ quality: settings.quality, chromaSubsampling: settings.chromaSubsampling }).toFile(destination);
    return;
  }
  image.resize({ [settings.axis]: settings.edge, ...resizeOptions });
  if (settings.format === 'jpeg') {
    image.flatten({ background }).jpeg({ quality: settings.quality, chromaSubsampling: settings.chromaSubsampling });
  } else {
    image.webp({ quality: settings.quality, effort: 5, smartSubsample: true });
  }
  await image.toFile(destination);
}

async function derivative(input, settings, outputs) {
  const key = digest(JSON.stringify({ source: input.source.sha256, encoder, settings, policy: 1 })).slice(0, 32);
  const filename = `${key}.${settings.format === 'jpeg' ? 'jpg' : settings.format}`;
  const stored = path.join(cache, filename);
  try {
    await stat(stored);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const temp = `${stored}.${process.pid}.tmp`;
    try {
      await encode(input, settings, temp);
      await rename(temp, stored);
    } finally {
      await rm(temp, { force: true });
    }
  }
  const target = path.join(generated, filename);
  if (!outputs.has(filename)) {
    try {
      await stat(target);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      await copyFile(stored, target);
    }
    outputs.add(filename);
  }
  const meta = await sharp(stored).metadata();
  if (!meta.hasProfile || meta.exif || meta.orientation) throw new Error(`Invalid public image metadata: ${filename}`);
  return { filename, width: meta.width, height: meta.height, bytes: meta.size ?? (await stat(stored)).size, ...settings, sourceSha256: input.source.sha256 };
}

export async function preparePhotographs(log = console) {
  const records = await readGallery();
  const sessions = await getSessions();
  const outputs = new Set(['index.json']);
  const index = {};
  const report = [];
  const seen = new Map();
  await mkdir(generated, { recursive: true });
  await mkdir(cache, { recursive: true });
  for (const record of records) {
    const session = record.session ? sessions.get(record.session) : undefined;
    if (record.session && !session) throw new Error(`${record.id}: missing session ${record.session}`);
    if (record.draft || session?.draft) continue;
    log.info(`Preparing ${record.title} (${record.images.length} photographs)`);
    const destinations = index[record.id] = {};
    for (const photo of record.images) {
      const input = await inventory(path.join(root, photo.source));
      const key = `${record.id}/${photo.id}`;
      if (seen.has(input.source.sha256)) throw new Error(`${key}: duplicate source bytes match ${seen.get(input.source.sha256)}`);
      seen.set(input.source.sha256, key);
      const colour = colourPolicy(photo, input);
      const variants = [];
      const gallery = photo.role === 'primary';
      const versions = ['primary', 'revision'].includes(photo.role);
      for (const settings of candidateSettings(input, {
        gallery,
        lead: versions && !!(record.feature || record.session),
        support: !versions || (!record.feature && !record.session && !gallery),
        social: record.feature === photo.id || (record.social ?? (record.session && record.images.find((image) => image.role === 'primary').id)) === photo.id,
      })) {
        variants.push(await derivative(input, settings, outputs));
      }
      destinations[photo.id] = variants.map(({ filename, width, height, purpose }) => ({ filename, width, height, purpose }));
      report.push({
        subject: record.id, revision: photo.id, role: photo.role, source: input.source, colour,
        captureDate: session?.sessionDate ?? record.captureDate,
        credit: photo.credit ?? defaultCredit, processing: photo.processing, variants,
      });
    }
  }
  const indexFile = path.join(generated, 'index.json');
  const serialized = JSON.stringify(index);
  const current = await readFile(indexFile, 'utf8').catch((error) => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (current !== serialized) await writeFile(indexFile, serialized);
  for (const filename of await readdir(generated)) {
    if (!outputs.has(filename)) await rm(path.join(generated, filename));
  }
  await writeFile(path.join(privateDirectory, 'derivatives.json'), JSON.stringify({ encoder, photographs: report }, null, 2) + '\n');
  log.info(`Prepared ${report.length} photographs and ${outputs.size - 1} web assets`);
}

export function arcPhotographs() {
  return {
    name: 'arcp',
    hooks: {
      'astro:config:setup': async ({ command, logger }) => {
        if (command === 'build' || command === 'dev' || command === 'sync') await preparePhotographs(logger);
      },
      'astro:build:done': async ({ dir, logger }) => {
        const directory = fileURLToPath(dir);
        const files = await readdir(directory, { recursive: true, withFileTypes: true });
        let bytes = 0;
        for (const file of files) {
          if (file.isFile()) bytes += (await stat(path.join(file.parentPath ?? file.path, file.name))).size;
        }
        logger.info(`Published tree would use ${(bytes / 1e6).toFixed(1)} MB of the 1,000 MB GitHub Pages budget`);
        if (bytes > 1_000_000_000) throw new Error('Build exceeds the GitHub Pages publication budget.');
      },
    },
  };
}
