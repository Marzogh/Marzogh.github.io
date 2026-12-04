import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { preparePhotographs } from './assets.mjs';
import { colourImage, colourPolicy, defaultCredit, digest, formats, galleryFile, getSessions, idPattern, inventory, photoDirectory, readGallery, root, validateGallery } from './photographs.mjs';

const [requestFile, mode, approvedFingerprint, ...extra] = process.argv.slice(2);
const apply = mode === '--apply';
if (!requestFile || (mode && !apply && mode !== '--dry-run') || (apply !== !!approvedFingerprint) || extra.length) {
  console.error('Usage: npm run photography:intake -- request.json [--dry-run | --apply FINGERPRINT]');
  process.exit(2);
}
const privateDirectory = path.join(root, '.arcp');
const provenanceFile = path.join(privateDirectory, 'intake.json');
const lock = path.join(privateDirectory, 'intake.lock');
let locked = false;

async function readProvenance() {
  try {
    return JSON.parse(await readFile(provenanceFile, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return {};
  }
}

async function writeJson(file, data) {
  const temporary = `${file}.${process.pid}.tmp`;
  try {
    await writeFile(temporary, JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
    await rename(temporary, file);
  } finally {
    await rm(temporary, { force: true });
  }
}

async function fileBytes(file) {
  try {
    return await readFile(file);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

async function run() {
  if (apply) {
    await mkdir(privateDirectory, { recursive: true });
    try {
      await mkdir(lock);
      locked = true;
    } catch (error) {
      if (error.code === 'EEXIST') throw new Error('Another intake is running. Check it has stopped before clearing .arcp/intake.lock.');
      throw error;
    }
  }

  const request = JSON.parse(await readFile(requestFile, 'utf8'));
  const { subject, entry, image, input: suppliedFile } = request;
  if (typeof subject !== 'string' || !idPattern.test(subject) || !image || typeof image.id !== 'string'
    || !idPattern.test(image.id) || typeof suppliedFile !== 'string') throw new Error('Supply a source filename, subject ID and image ID.');

  const sourceFile = path.resolve(path.dirname(path.resolve(requestFile)), suppliedFile);
  console.info(`Reading photograph for ${subject}/${image.id}: ${path.basename(sourceFile)}`);
  const source = await inventory(sourceFile);
  const { metadata } = source;
  if (!formats.has(metadata.format) || (metadata.pages ?? 1) > 1) {
    throw new Error('Supply a finished, single-frame JPEG, PNG, WebP or TIFF export.');
  }

  const records = await readGallery();
  const provenance = await readProvenance();
  const key = `${subject}/${image.id}`;
  const existing = records.find(({ id }) => id === subject);
  const prior = existing?.images.find(({ id }) => id === image.id);
  if (prior) throw new Error(`${key} already exists. Supply a new ID for a revised export.`);
  if (existing && entry) throw new Error('Acquisition already exists for this subject. Remove entry from the request and add only the image.');
  if (!existing && !entry) throw new Error('A new subject needs entry metadata and a primary image.');
  if (existing && image.role === 'revision' && !image.processing?.trim()) {
    throw new Error('Add processing information for a revised export.');
  }
  if (image.processedDate !== undefined && (typeof image.processedDate !== 'string'
    || !/^\d{4}-\d{2}-\d{2}$/.test(image.processedDate)
    || !Number.isFinite(+new Date(image.processedDate))
    || new Date(image.processedDate).toISOString().slice(0, 10) !== image.processedDate)) {
    throw new Error('Use YYYY-MM-DD for the processing date.');
  }
  for (const [id, record] of Object.entries(provenance)) {
    if (id !== key && record.input.sha256 === source.source.sha256) throw new Error(`Duplicate original matches ${id}.`);
  }
  for (const record of records) {
    for (const photo of record.images) {
      const bytes = await readFile(path.join(root, photo.source));
      if (digest(bytes) === source.source.sha256) throw new Error(`Duplicate source matches ${record.id}/${photo.id}.`);
    }
  }

  const credit = image.credit ?? defaultCredit;
  const colour = colourPolicy({ assumeSrgb: image.assumeSrgb }, source);
  const { width, height } = metadata.autoOrient;
  const canKeep = metadata.format !== 'tiff' && Math.max(width, height) <= 3840 && (metadata.orientation ?? 1) === 1
    && !metadata.exif && !metadata.xmp && !metadata.iptc && !metadata.comments?.length
    && (!metadata.icc || /srgb/i.test(source.source.icc?.description ?? ''));
  const extension = canKeep ? (metadata.format === 'jpeg' ? 'jpg' : metadata.format) : metadata.hasAlpha ? 'png' : 'jpg';
  const destination = `${photoDirectory}/${subject}/${image.id}.${extension}`;
  const {
    id, label, alt, caption, role, processing, link, processedDate, sequence, annotationOf,
  } = image;
  const proposal = {
    id, label, alt, caption, role, processing, processedDate, link, credit, sequence, annotationOf,
    assumeSrgb: canKeep && !metadata.hasProfile ? true : undefined,
    source: destination,
  };
  const record = existing ?? {
    id: subject,
    title: entry.title,
    category: entry.category,
    description: entry.description,
    captureDate: entry.captureDate,
    location: entry.location,
    session: entry.session,
    link: entry.link,
    linkLabel: entry.linkLabel,
    draft: entry.draft,
    images: [],
  };
  const updated = existing
    ? records.map((item) => item === existing ? { ...item, images: [...item.images, proposal] } : item)
    : [...records, { ...record, images: [proposal] }];
  validateGallery(updated);
  const sessions = await getSessions();
  const session = record.session && sessions.get(record.session);
  if (record.session && !session) throw new Error(`Missing session: ${record.session}`);
  if (record.session && record.captureDate) throw new Error('Store the acquisition date in the linked session.');

  const details = {
    subject, existing: !!existing, draft: !!(record.draft || session?.draft),
    input: source.source, colour,
    captureDate: session?.sessionDate ?? record.captureDate ?? null,
    credit,
    master: { destination, treatment: canKeep ? 'Keep reviewed source bytes' : 'Orient and convert to an sRGB web master, maximum long edge 3840 px' },
    entry: existing ? undefined : { ...record, images: undefined },
    image: proposal,
  };
  if (details.draft) console.info('Draft subject. A normal site build will omit it and its new assets.');
  const fingerprint = digest(JSON.stringify(details));
  console.info(JSON.stringify(details, null, 2));
  console.info(`Review fingerprint: ${fingerprint}`);
  if (!apply) {
    console.info('Dry run finished. No photograph, gallery record or provenance file was written.');
    return;
  }
  if (fingerprint !== approvedFingerprint) throw new Error('The fingerprint changed. Review a fresh dry run before applying.');

  let master = source.buffer;
  if (!canKeep) {
    const pipeline = colourImage(master).resize({ width: 3840, height: 3840, fit: 'inside', withoutEnlargement: true, kernel: 'lanczos3' });
    master = await (extension === 'png' ? pipeline.png() : pipeline.jpeg({ quality: 97, chromaSubsampling: '4:4:4' })).toBuffer();
  }
  const output = path.join(root, destination);
  const existingMaster = await fileBytes(output);
  if (existingMaster && digest(existingMaster) !== digest(master)) throw new Error(`An unrelated web master already exists at ${destination}.`);
  await mkdir(path.dirname(output), { recursive: true });
  const oldProvenance = await fileBytes(provenanceFile);
  try {
    if (!existingMaster) await writeFile(output, master, { flag: 'wx' });
    const dimensions = await inventory(output);
    await writeJson(provenanceFile, { ...provenance, [key]: {
      ...details, fingerprint, recordedAt: new Date().toISOString(), webMaster: { ...dimensions.source, path: destination },
    } });
    await writeJson(galleryFile, updated);
  } catch (error) {
    if (!existingMaster) await rm(output, { force: true });
    if (oldProvenance) await writeFile(provenanceFile, oldProvenance);
    else await rm(provenanceFile, { force: true });
    throw error;
  }
  await preparePhotographs();
  console.info(`Added ${key}. Run the normal site build to verify the final footprint.`);
}

try {
  await run();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  if (locked) await rm(lock, { recursive: true, force: true });
}
