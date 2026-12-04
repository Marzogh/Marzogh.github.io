import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';
import { DOC_SECTION_LABELS } from './utils/docs';

// ------------------------
// Blog Collection
// ------------------------

const blog = defineCollection({
  loader: glob({ base: './src/content/blog', pattern: '**/*.{md,mdx}' }),
  schema: () =>
    z.object({
      title: z.string(),
      description: z.string(),
      pubDate: z.coerce.date().optional(),
      updatedDate: z.coerce.date().optional(),
      draft: z.boolean().default(false),
      tags: z.array(z.string()).default([]),
      type: z.string().optional(),
      toc: z.array(z.object({
        slug: z.string(),
        text: z.string(),
      })).default([]),
      pullQuotes: z.array(z.string()).default([]),
      featured: z.boolean().default(false),
      image: z.string().optional(),
      headerStyle: z.enum(['panel', 'plain']).optional(),
    }),
});

// ------------------------
// Projects Collection
// ------------------------

const projects = defineCollection({
  loader: glob({ base: './src/content/projects', pattern: '**/*.{md,mdx}' }),
  schema: () =>
    z.object({
      title: z.string(),
      description: z.string(),
      author: z.string().optional(),
      licence: z.string().optional(),
      titleWordmark: z.string().min(1).optional(),
      titleWordmarkImages: z.object({
        light: z.string().min(1),
        dark: z.string().min(1),
      }).optional(),
      articleStyle: z.enum(['default', 'editorial']).default('default'),
      pubDate: z.coerce.date().optional(),
      updatedDate: z.coerce.date().optional(),
      draft: z.boolean().default(false),
      tags: z.array(z.string()).default([]),
      type: z.string().optional(),
      featured: z.boolean().default(false),
      github: z.string().url().optional(),
      demo: z.union([
        z.string().url(),
        z.string().regex(/^\/(?!\/).+/, 'Must be an absolute URL or a site-relative path starting with /.'),
      ]).optional(),
      demoLabel: z.string().optional(),
      image: z.string().optional(),
      latestImage: z.string().optional(),
      imageAlt: z.string().optional(),
      imageCredit: z.string().optional(),
      titleLockup: z.object({
        primary: z.string(),
        primaryLanguage: z.string().optional(),
        primarySubtitle: z.string().optional(),
        secondary: z.string().optional(),
        secondarySubtitle: z.string().optional(),
        footnote: z.string().optional(),
        mottoFootnote: z.string().optional(),
      }).optional(),
      imagePresentation: z.enum(['default', 'portrait']).default('default'),
      headerStyle: z.enum(['panel', 'plain']).optional(),
    }),
});

// ------------------------
// Tools Collection
// ------------------------

const tools = defineCollection({
  loader: glob({ base: './src/content/tools', pattern: '**/*.{md,mdx}' }),
  schema: () =>
    z.object({
      title: z.string(),
      description: z.string(),
      pubDate: z.coerce.date().optional(),
      updatedDate: z.coerce.date().optional(),
      draft: z.boolean().default(false),
      tags: z.array(z.string()).default([]),
      headerStyle: z.enum(['panel', 'plain']).optional(),
    }),
});

// ------------------------
// Documentation Collection
// ------------------------

const docs = defineCollection({
  loader: glob({ base: './src/content/docs', pattern: '**/*.{md,mdx}' }),
  schema: () =>
    z.object({
      title: z.string(),
      description: z.string(),
      pubDate: z.coerce.date().optional(),
      updatedDate: z.coerce.date().optional(),
      draft: z.boolean().default(false),
      section: z.enum(DOC_SECTION_LABELS).default('General'),
      order: z.number().optional(),
      tags: z.array(z.string()).default([]),
      type: z.string().optional(),
      featured: z.boolean().default(false),
      image: z.string().optional(),
      headerStyle: z.enum(['panel', 'plain', 'tool']).optional(),
    }),
});

// ------------------------
// Education Collection
// ------------------------

const education = defineCollection({
  loader: glob({ base: './src/content/education', pattern: '**/*.{md,mdx}' }),
  schema: () =>
    z.object({
      title: z.string(),
      description: z.string(),
      pubDate: z.coerce.date().optional(),
      updatedDate: z.coerce.date().optional(),
      draft: z.boolean().default(false),
      level: z.string().optional(),
      subject: z.string().optional(),
      course: z.string().optional(),
      unit: z.string().optional(),
      audience: z.enum(['student', 'teacher', 'both']).optional(),
      renderMode: z.enum(['document', 'interactive-document']).default('document'),
      order: z.number().optional(),
      sequence: z.number().optional(),
      tags: z.array(z.string()).default([]),
      resourceType: z.string().optional(),
      type: z.string().optional(),
      featured: z.boolean().default(false),
      showInIndex: z.boolean().default(true),
      showInLanding: z.boolean().default(true),
      image: z.string().optional(),
      source: z.string().optional(),
      sourceSlug: z.string().optional(),
      legacyUrl: z.string().optional(),
      downloadable: z.boolean().default(false),
      downloadTargets: z.array(z.object({
        label: z.string(),
        url: z.string(),
      })).default([]),
      headerStyle: z.enum(['panel', 'plain']).optional(),
      homeCategory: z.string().optional(),
    }),
});

// ------------------------
// Astrophotography Collection

// ------------------------

const astrophotography = defineCollection({
  loader: glob({ base: './src/content/astrophotography', pattern: '**/*.{md,mdx}' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      description: z.string(),
      pubDate: z.coerce.date().optional(),
      updatedDate: z.coerce.date().optional(),
      draft: z.boolean().default(false),
      tags: z.array(z.string()).default([]),
      type: z.string().optional(),
      featured: z.boolean().default(false),

      target: z.string().optional(),
      sessionDate: z.coerce.date().optional(),
      location: z.string().optional(),
      camera: z.string().optional(),
      lensOrTelescope: z.string().optional(),
      mount: z.string().optional(),
      filters: z.array(z.string()).default([]),
      totalIntegrationMinutes: z.number().optional(),
      lightFrames: z.number().int().positive().optional(),
      exposureSeconds: z.number().positive().optional(),
      processing: z.array(z.string()).default([]),
      headerStyle: z.enum(['panel', 'plain']).optional(),

      image: image().optional(),
      gallery: z.array(image()).optional(),
    }),
});

export const collections = {
  blog,
  projects,
  tools,
  docs,
  education,
  astrophotography,
};
