/**
 * Geração de imagem via Vercel AI SDK + Replicate provider.
 * Suporta text-to-image, seed fixo, img2img (referência) e presets.
 */

import { experimental_generateImage as generateImage } from "ai"
import { createReplicate } from "@ai-sdk/replicate"

const MODEL_ID = "stability-ai/sdxl:7762fd07cf82c948538e41f63f77d685e02b063e37e496e96eefd46c929f9bdc"

// ── Presets ──────────────────────────────────────────────────────────────────

export interface Preset {
  label: string
  prefix: string
  suffix: string
  negativeExtra: string
}

export const PRESETS: Record<string, Preset> = {
  character: {
    label: "Personagem / Sprite",
    prefix: "single isolated character sprite of",
    suffix: "pixel art, 16-bit style, clean pixel edges, isolated sprite, white background, centered, no environment, no ground, no scenery, game asset, no anti-aliasing",
    negativeExtra: "background, scenery, environment, ground, grass, trees, landscape, floor, terrain, multiple characters",
  },
  item: {
    label: "Item / Objeto",
    prefix: "single isolated game item icon of",
    suffix: "pixel art, 16-bit style, clean pixel edges, isolated object, white background, centered, icon style, game asset, no anti-aliasing",
    negativeExtra: "background, scenery, environment, ground, character, person, hand holding, multiple items",
  },
  tile: {
    label: "Tile / Terreno",
    prefix: "seamless tileable texture of",
    suffix: "pixel art, 16-bit style, clean pixel edges, top-down view, seamless pattern, tileable, game tile, no anti-aliasing",
    negativeExtra: "character, person, object, item, isolated, border, frame, vignette",
  },
  building: {
    label: "Cenário / Building",
    prefix: "isometric pixel art building of",
    suffix: "pixel art, 16-bit style, clean pixel edges, isometric view, white background, isolated building, game asset, no anti-aliasing",
    negativeExtra: "character, person, ground texture, landscape, sky, clouds, multiple buildings",
  },
}

const BASE_NEGATIVE = "blurry, photo, realistic, 3d render, smooth, anti-aliased, low quality, watermark, text, sprite sheet, multiple views, turnaround, grid, collage, montage"

// ── Generate ─────────────────────────────────────────────────────────────────

export interface GenerateOptions {
  description: string
  width: number
  height: number
  styleHints?: string
  angleHint?: string
  preset?: string
  token: string
  seed?: number
  referenceImage?: Uint8Array
  promptStrength?: number
}

export async function generatePixelArt(opts: GenerateOptions): Promise<Uint8Array> {
  const replicate = createReplicate({ apiToken: opts.token })
  const preset = PRESETS[opts.preset ?? "character"]

  const parts: string[] = []
  if (opts.angleHint) parts.push(opts.angleHint)
  parts.push(`${preset.prefix} ${opts.description}`)
  if (opts.styleHints) parts.push(opts.styleHints)
  parts.push(preset.suffix)
  const prompt = parts.join(", ")

  const negativePrompt = `${BASE_NEGATIVE}, ${preset.negativeExtra}`

  const { image } = await generateImage({
    model: replicate.image(MODEL_ID),
    prompt,
    size: `${Math.max(opts.width * 8, 512)}x${Math.max(opts.height * 8, 256)}` as `${number}x${number}`,
    seed: opts.seed,
    files: opts.referenceImage
      ? [{ data: opts.referenceImage, mimeType: "image/png" as const }]
      : undefined,
    providerOptions: {
      replicate: {
        negative_prompt: negativePrompt,
        num_inference_steps: 30,
        guidance_scale: 7.5,
        maxWaitTimeInSeconds: 60,
        ...(opts.referenceImage ? { prompt_strength: opts.promptStrength ?? 0.7 } : {}),
      },
    },
  })

  return image.uint8Array
}
