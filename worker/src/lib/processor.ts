/**
 * Pós-processamento de imagem em JavaScript puro.
 * Usa upng-js (zero deps nativas) — compatível com Cloudflare Workers/Pages.
 *
 * Pipeline:
 *  1. Decodifica PNG via UPNG
 *  2. Redimensiona para tamanho nativo (nearest-neighbor)
 *  3. Quantiza cada pixel para a cor mais próxima da paleta
 *  4. Retorna PNG em Uint8Array
 */

// @ts-expect-error — upng-js não tem types
import UPNG from "upng-js"

export type RGB = [number, number, number]

// ── Paletas embutidas ──────────────────────────────────────────────────────

export const PALETTES: Record<string, RGB[]> = {
  "merchants-of-vercel": [
    [32,  16,  4 ], [72,  40,  10], [128, 72,  20], [185, 120, 46],
    [228, 172, 85], [255, 212, 100],[148, 82,  12], [205, 128, 32],
    [248, 178, 62], [36,  20,  5 ], [92,  52,  14], [140, 85,  28],
    [88,  82,  76], [148, 140, 130],[200, 195, 185],[255, 255, 255],
    [20,  15,  30], [60,  80,  40], [90,  120, 55], [140, 170, 80],
    [50,  60,  100],[80,  100, 160],[180, 50,  20], [220, 80,  40],
    [0,   0,   0 ],
  ],
}

// ── Helpers ────────────────────────────────────────────────────────────────

function nearestColor(r: number, g: number, b: number, palette: RGB[]): RGB {
  let best = palette[0]
  let bestDist = Infinity
  for (const [pr, pg, pb] of palette) {
    const d = (pr - r) ** 2 + (pg - g) ** 2 + (pb - b) ** 2
    if (d < bestDist) { bestDist = d; best = [pr, pg, pb] }
  }
  return best
}

/** Decodifica PNG bruto para RGBA via UPNG */
function decodeImage(bytes: Uint8Array): {
  data: Uint8ClampedArray
  width: number
  height: number
} {
  const img = UPNG.decode(bytes.buffer)
  const rgba = UPNG.toRGBA8(img)[0]
  return {
    data: new Uint8ClampedArray(rgba),
    width: img.width,
    height: img.height,
  }
}

/** Nearest-neighbor resize */
function resizeNearest(
  src: Uint8ClampedArray,
  srcW: number, srcH: number,
  dstW: number, dstH: number,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(dstW * dstH * 4)
  const xRatio = srcW / dstW
  const yRatio = srcH / dstH
  for (let y = 0; y < dstH; y++) {
    for (let x = 0; x < dstW; x++) {
      const srcX = Math.floor(x * xRatio)
      const srcY = Math.floor(y * yRatio)
      const si = (srcY * srcW + srcX) * 4
      const di = (y * dstW + x) * 4
      out[di]   = src[si]
      out[di+1] = src[si+1]
      out[di+2] = src[si+2]
      out[di+3] = src[si+3]
    }
  }
  return out
}

/** Quantiza pixels para paleta (preserva transparência) */
function quantizeToPalette(
  data: Uint8ClampedArray,
  palette: RGB[],
  bgThreshold = 240,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data.length)
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i+1], b = data[i+2], a = data[i+3]
    if (r > bgThreshold && g > bgThreshold && b > bgThreshold) {
      out[i] = 0; out[i+1] = 0; out[i+2] = 0; out[i+3] = 0
      continue
    }
    if (a < 10) { out[i+3] = 0; continue }
    const [nr, ng, nb] = nearestColor(r, g, b, palette)
    out[i] = nr; out[i+1] = ng; out[i+2] = nb; out[i+3] = 255
  }
  return out
}

/** Encoda RGBA para PNG via UPNG (sem compressão pesada — 0 = sem filtro) */
function encodePNG(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): Uint8Array {
  const buf = UPNG.encode([data.buffer], width, height, 0)
  return new Uint8Array(buf)
}

// ── Pipeline principal ─────────────────────────────────────────────────────

export interface ProcessResult {
  nativePng: Uint8Array
  previewPng: Uint8Array
  nativeWidth: number
  nativeHeight: number
}

export async function processImage(
  sourceBytes: Uint8Array,
  targetWidth: number,
  targetHeight: number,
  paletteName: string = "merchants-of-vercel",
  previewScale: number = 4,
): Promise<ProcessResult> {
  const palette = PALETTES[paletteName] ?? PALETTES["merchants-of-vercel"]

  // 1. Decodifica
  const { data, width, height } = decodeImage(sourceBytes)

  // 2. Resize nativo (nearest-neighbor)
  const resized = resizeNearest(data, width, height, targetWidth, targetHeight)

  // 3. Quantiza para paleta
  const quantized = quantizeToPalette(resized, palette)

  // 4. Encode nativo
  const nativePng = encodePNG(quantized, targetWidth, targetHeight)

  // 5. Preview 4x
  const pw = targetWidth * previewScale
  const ph = targetHeight * previewScale
  const previewData = resizeNearest(quantized, targetWidth, targetHeight, pw, ph)
  const previewPng = encodePNG(previewData, pw, ph)

  return { nativePng, previewPng, nativeWidth: targetWidth, nativeHeight: targetHeight }
}
