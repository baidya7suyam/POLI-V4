import { GoogleGenAI } from '@google/genai';

export type ServiceImageTag =
  | 'nail_extensions'
  | 'manicure_pedicure'
  | 'nail_art'
  | 'flower_3d_nails'
  | 'nail_removal'
  | 'gel_manicure'
  | 'lashes'
  | 'hair'
  | 'skin_facial'
  | 'bridal';

/**
 * Curated Poli studio photo mapping — every extracted category and service gets
 * an authentic, high-resolution local studio image matched to the treatment type.
 */
export const SERVICE_IMAGE_LIBRARY: Record<ServiceImageTag, string> = {
  nail_extensions: '/src/assets/images/nail_extensions_thumb_1798135364827.jpg',
  manicure_pedicure: '/src/assets/images/manicure_pedicure_thumb_1798135364655.jpg',
  nail_art: '/src/assets/images/nail_art_thumb_1798135366187.jpg',
  flower_3d_nails: '/src/assets/images/flower_3d_nails_thumb_1798135366481.jpg',
  nail_removal: '/src/assets/images/nail_removal_thumb_1798135366057.jpg',
  gel_manicure: '/assets/poli/service_gel_nails.jpg',
  lashes: '/assets/poli/service_lash_brow.jpg',
  hair: '/assets/poli/service_hair_gloss.jpg',
  skin_facial: '/assets/poli/service_facial_glow.jpg',
  bridal: '/assets/poli/service_bridal_glam.jpg',
};

export function resolveImageForTag(tag: string | undefined, fallbackName = ''): string {
  const cleanTag = (tag || '').trim().toLowerCase() as ServiceImageTag;
  if (cleanTag in SERVICE_IMAGE_LIBRARY) {
    return SERVICE_IMAGE_LIBRARY[cleanTag];
  }
  const text = fallbackName.toLowerCase();
  if (/3d|flower|floral|pearl|charm/.test(text)) return SERVICE_IMAGE_LIBRARY.flower_3d_nails;
  if (/extension|acrylic|poly|builder|biab|tip/.test(text)) return SERVICE_IMAGE_LIBRARY.nail_extensions;
  if (/remov|soak|refill|infill|repair|maint|cuticle/.test(text)) return SERVICE_IMAGE_LIBRARY.nail_removal;
  if (/art|chrome|french|ombre|foil|line|cat eye/.test(text)) return SERVICE_IMAGE_LIBRARY.nail_art;
  if (/pedi|spa|mani.*pedi|hand.*foot/.test(text)) return SERVICE_IMAGE_LIBRARY.manicure_pedicure;
  if (/lash|brow|lift|tint|lamination/.test(text)) return SERVICE_IMAGE_LIBRARY.lashes;
  if (/hair|keratin|blowout|gloss|color|balayage|cut/.test(text)) return SERVICE_IMAGE_LIBRARY.hair;
  if (/facial|skin|hydra|peel|glow|clean/.test(text)) return SERVICE_IMAGE_LIBRARY.skin_facial;
  if (/bridal|makeup|glam|wedding|party/.test(text)) return SERVICE_IMAGE_LIBRARY.bridal;
  return SERVICE_IMAGE_LIBRARY.gel_manicure;
}

export function resolveCoreCategory(tag: string | undefined, name = ''): 'nails' | 'hair' | 'skin' | 'lash_brow' | 'bridal' {
  const key = `${tag || ''} ${name}`.toLowerCase();
  if (/lash|brow/.test(key)) return 'lash_brow';
  if (/hair|keratin|blowout|gloss|balayage/.test(key)) return 'hair';
  if (/facial|skin|hydra|peel/.test(key)) return 'skin';
  if (/bridal|makeup|glam|wedding/.test(key)) return 'bridal';
  return 'nails';
}

export interface UploadedMenuFile {
  name: string;
  mimeType: string;
  base64Data: string;
}

export interface ExtractedMenuCategory {
  name: string;
  image_tag: ServiceImageTag;
}

export interface ExtractedMenuService {
  name: string;
  category_name: string;
  description: string;
  price_amount: number;
  duration_min: number;
  image_tag: ServiceImageTag;
}

export interface ParsedMenuResult {
  categories: ExtractedMenuCategory[];
  services: ExtractedMenuService[];
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env['GEMINI_API_KEY'] || '').trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const IMAGE_TAG_ENUM: ServiceImageTag[] = [
  'nail_extensions',
  'manicure_pedicure',
  'nail_art',
  'flower_3d_nails',
  'nail_removal',
  'gel_manicure',
  'lashes',
  'hair',
  'skin_facial',
  'bridal',
];

const MENU_SCHEMA = {
  type: 'object',
  properties: {
    categories: {
      type: 'array',
      description: 'Unique service categories found in the menu.',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Clean category title (e.g., Nail Extensions, Lashes).' },
          image_tag: {
            type: 'string',
            enum: IMAGE_TAG_ENUM,
            description: 'Most suitable studio photo category tag.',
          },
        },
        required: ['name', 'image_tag'],
      },
    },
    services: {
      type: 'array',
      description: 'All individual services extracted from the menu.',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Service name.' },
          category_name: { type: 'string', description: 'Matching category name from categories[].' },
          description: { type: 'string', description: 'Short 1-sentence description (empty if none listed).' },
          price_amount: { type: 'number', description: 'Numeric price value (0 if not specified).' },
          duration_min: { type: 'number', description: 'Estimated duration in minutes (default 60 if omitted).' },
          image_tag: {
            type: 'string',
            enum: IMAGE_TAG_ENUM,
            description: 'Most suitable studio photo tag for this specific service.',
          },
        },
        required: ['name', 'category_name', 'description', 'price_amount', 'duration_min', 'image_tag'],
      },
    },
  },
  required: ['categories', 'services'],
};

export async function parseMenuFilesWithAI(params: {
  files: UploadedMenuFile[];
  currencyCode: string;
}): Promise<ParsedMenuResult> {
  if (!params.files.length) {
    throw new Error('Please upload at least one menu file (PDF, image, CSV, or TXT).');
  }

  const ai = getGeminiClient();
  const blocks: Array<Record<string, unknown>> = [
    {
      type: 'text',
      text: [
        `Extract all salon/studio service categories and individual services from the attached menu file(s).`,
        `Studio currency: ${params.currencyCode}.`,
        `Normalize category names cleanly (Title Case), extract numeric prices without currency symbols, and infer reasonable durations (e.g., removal 30 min, manicure 45-60 min, extensions 90-120 min, lash lift 60 min, bridal 120 min) if the menu omits durations.`,
        `Assign the best matching image_tag from: ${IMAGE_TAG_ENUM.join(', ')}.`,
        `If a single-service menu lists no categories, group items into clear logical categories.`,
      ].join('\n'),
    },
  ];

  for (const file of params.files.slice(0, 6)) {
    const cleanBase64 = file.base64Data.includes(',')
      ? file.base64Data.split(',')[1] || ''
      : file.base64Data;
    const mime = (file.mimeType || '').toLowerCase();

    if (mime.startsWith('image/')) {
      blocks.push({
        type: 'image',
        mime_type: mime,
        data: cleanBase64,
      });
    } else if (mime === 'application/pdf') {
      blocks.push({
        type: 'document',
        mime_type: 'application/pdf',
        data: cleanBase64,
      });
    } else if (mime.includes('csv') || mime.startsWith('text/') || /\.(csv|txt|tsv)$/i.test(file.name)) {
      const decoded = Buffer.from(cleanBase64, 'base64').toString('utf8').slice(0, 20000);
      blocks.push({
        type: 'text',
        text: `File "${file.name}":\n${decoded}`,
      });
    } else {
      throw new Error(`Unsupported file type (${file.name}). Please upload PDF, PNG, JPG, WebP, CSV, or TXT files.`);
    }
  }

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: blocks as never,
    system_instruction:
      'You are a precision salon menu extractor. Return strictly valid JSON matching the requested schema with zero invented prices.',
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: MENU_SCHEMA as never,
    },
    generation_config: { thinking_level: 'low' },
    store: false,
  });

  const rawText = (interaction.output_text || '').trim();
  if (!rawText) {
    throw new Error('AI menu parser returned empty output.');
  }

  const parsed = JSON.parse(rawText) as ParsedMenuResult;
  return {
    categories: Array.isArray(parsed.categories) ? parsed.categories : [],
    services: Array.isArray(parsed.services) ? parsed.services : [],
  };
}
