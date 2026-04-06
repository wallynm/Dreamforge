"""
Pós-processamento: redimensiona para pixel art nativo,
quantiza para a paleta do projeto e aplica outline.
"""

from __future__ import annotations
from PIL import Image, ImageFilter
from pathlib import Path
import json
import math


def load_palette(palette_path: Path) -> list[tuple[int, int, int]]:
    data = json.loads(palette_path.read_text())
    return [tuple(c) for c in data["colors"]]


def quantize_to_palette(
    img: Image.Image,
    palette_colors: list[tuple[int, int, int]],
) -> Image.Image:
    """Mapeia cada pixel para a cor mais próxima da paleta (distância euclidiana)."""
    rgb = img.convert("RGB")
    pixels = list(rgb.getdata())

    def nearest(pixel):
        r, g, b = pixel
        best = min(
            palette_colors,
            key=lambda c: (c[0]-r)**2 + (c[1]-g)**2 + (c[2]-b)**2
        )
        return best

    quantized = [nearest(p) for p in pixels]
    out = Image.new("RGB", rgb.size)
    out.putdata(quantized)
    return out


def remove_background(img: Image.Image, threshold: int = 240) -> Image.Image:
    """
    Converte pixels muito claros (fundo branco/cinza claro) para transparente.
    Útil quando o modelo não gera fundo transparente.
    """
    rgba = img.convert("RGBA")
    data = rgba.getdata()
    new_data = []
    for r, g, b, a in data:
        if r > threshold and g > threshold and b > threshold:
            new_data.append((r, g, b, 0))
        else:
            new_data.append((r, g, b, a))
    rgba.putdata(new_data)
    return rgba


def resize_to_pixel_grid(
    img: Image.Image,
    target_width: int,
    target_height: int,
) -> Image.Image:
    """Redimensiona para o tamanho nativo usando NEAREST (sem suavização)."""
    return img.resize((target_width, target_height), Image.NEAREST)


def upscale_preview(img: Image.Image, scale: int = 4) -> Image.Image:
    """Gera versão ampliada para preview, mantendo visual pixel art."""
    w, h = img.size
    return img.resize((w * scale, h * scale), Image.NEAREST)


def process(
    source: Path,
    output_native: Path,
    output_preview: Path,
    native_width: int,
    native_height: int,
    palette_path: Path | None = None,
    preview_scale: int = 4,
    remove_bg: bool = True,
) -> None:
    """
    Pipeline completo:
    1. Carrega imagem gerada
    2. Remove fundo branco (opcional)
    3. Redimensiona para tamanho nativo (nearest)
    4. Quantiza para paleta (opcional)
    5. Salva nativo (PNG com transparência)
    6. Salva preview 4x
    """
    print(f"  Processando {source.name}...")

    img = Image.open(source)

    if remove_bg:
        img = remove_background(img)
        print("  ✓ Fundo removido")

    img = resize_to_pixel_grid(img, native_width, native_height)
    print(f"  ✓ Redimensionado para {native_width}x{native_height}px (nearest)")

    if palette_path and palette_path.exists():
        palette = load_palette(palette_path)
        # Quantiza só os pixels não-transparentes
        if img.mode == "RGBA":
            r, g, b, a = img.split()
            rgb = Image.merge("RGB", (r, g, b))
            rgb = quantize_to_palette(rgb, palette)
            r2, g2, b2 = rgb.split()
            img = Image.merge("RGBA", (r2, g2, b2, a))
        else:
            img = quantize_to_palette(img, palette)
        print(f"  ✓ Paleta aplicada ({len(palette)} cores)")

    output_native.parent.mkdir(parents=True, exist_ok=True)
    img.save(output_native, "PNG")
    print(f"  ✓ Nativo salvo: {output_native}")

    preview = upscale_preview(img, preview_scale)
    preview.save(output_preview, "PNG")
    print(f"  ✓ Preview salvo: {output_preview} ({preview_scale}x)")
