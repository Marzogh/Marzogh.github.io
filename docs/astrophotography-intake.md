# ArcP photograph intake

Keep the finished full-resolution export and editing files in the Arcturus Photography archive. The site uses an approved web master and generates its images during the Astro build. The intake command leaves the supplied file in place and never adds files to Git.

## Prepare the request

1. Supply a finished JPEG, PNG, WebP or flattened single-image TIFF. Embed its actual colour profile. Keep RAW, FITS, XISF, PSD and working TIFF files in the photographic archive.
2. Save a small JSON request beside the export, using a stable subject ID and a new image ID. The paths are relative to the request file. Keep the request outside the site repository.
3. Include the title and alternative text. Category, description, confirmed capture date, public location, captions and links are optional. For a known session, set `entry.session` to its Astro entry ID. Store that session’s date, equipment, exposure and acquisition notes in its MDX frontmatter. Add `entry.draft: true` to keep a new subject out of the local public build while it is being prepared.

An example new entry with illustrative text and no capture date:

```json
{
  "subject": "southern-cross-from-queensland",
  "input": "southern-cross-finished.jpg",
  "entry": {
    "title": "Southern Cross from Queensland",
    "category": "Nightscapes"
  },
  "image": {
    "id": "original",
    "role": "primary",
    "alt": "The four bright stars of the Southern Cross above a dark horizon"
  }
}
```

For another processing export of the same capture, use the existing subject ID and omit `entry`. Provide a new image ID, a short version label, and the software or method in `processing`. An optional `processedDate` records the editing date. This belongs to the version and has no effect on the original acquisition date.

```json
{
  "subject": "rho-ophiuchi-cloud-complex",
  "input": "rho-ophiuchi-pixinsight-2026.jpg",
  "image": {
    "id": "pixinsight-2026",
    "role": "revision",
    "label": "PixInsight 2026",
    "alt": "Reflection nebulae and dark dust in the Rho Ophiuchi field",
    "processing": "PixInsight, with a revised gradient correction"
  }
}
```

For a sequence, use `role: "sequence"`, an integer `sequence` position and a caption for each frame. A primary image can also have a sequence position. For an annotated export, use `role: "annotation"` and `annotationOf` with the ID of the exact matching image. Use `role: "context"` for supporting images and give the caption an attribution when relevant. Each image has its own alternative text and may override the default credit, Arcturus Photography (Prajwal Bhattaram).

## Review and import

```sh
npm run photography:intake -- "/path/to/request.json" --dry-run
npm run photography:intake -- "/path/to/request.json" --apply REVIEW_FINGERPRINT
npm run build
npm run validate:sitemap
```

The dry run lists the source hash, format, dimensions, byte size, ICC information, orientation, credit, confirmed capture date and proposed relationship. Compare the proposed relationship against the capture before copying the fingerprint. For a confirmed untagged sRGB export, set `image.assumeSrgb: true` and run the dry run again. An uncertain colour interpretation needs an export tagged with its actual profile.

The apply step verifies the fingerprint, writes the approved web master and gallery record, records provenance and generates derivatives. Review the updated archive and session before publishing. A draft can move into the local public build by changing its `draft` field after review. Restart the development server after any changes to the gallery metadata or images. Photo revisions retain their earlier files and IDs.

The private `.arcp/intake.json` records the actual supplied filename and source and web-master hashes. Keep it alongside the photographic archive or back it up separately. `.arcp/derivatives.json` records each build image’s dimensions, file size, colour treatment, source hash and encoder settings. It can be recreated from the gallery and the approved masters. Neither report is served by the site. The build logs the total static site size against the 1 GB GitHub Pages limit.

## Image checks before publishing

- Compare the source and display variants at matched size. Open the viewer and check bright stars, faint dust, dark gradients, edges, borders and signatures at full derivative resolution.
- Check the actual image candidates loaded on mobile and desktop. The lead is fetched early, offscreen images load lazily and the larger viewer image is requested on opening. Social previews use a separate padded 1200 × 630 composition.
- The build applies orientation once, uses colour-managed sRGB and strips metadata from public derivatives. Resizes use Lanczos3. Existing web-sized files without private metadata may be kept byte-identical. New web masters are capped at a 3840-pixel long edge. Displays use WebP. Viewer JPEGs use 4:4:4 chroma without enlarging the selected source.
- Keep private masters, intake provenance and historical ArcP artwork out of the published files. The original black and white ArcP wordmarks are copied byte-for-byte. The other eight variants are kept in the local brand source directory and documented in its manifest.
