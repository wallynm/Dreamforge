"""
Replicate API — gera imagem a partir de prompt de pixel art.
"""

import os
import replicate
import requests
from pathlib import Path


PIXEL_ART_MODEL = "stability-ai/sdxl:7762fd07cf82c948538e41f63f77d685e02b063e37e496e96eefd46c929f9bdc"

STYLE_PREFIX = (
    "pixel art, 16-bit sprite, side view, clean pixel edges, "
    "transparent background, game asset, no anti-aliasing, "
)

NEGATIVE_PROMPT = (
    "blurry, photo, realistic, 3d render, smooth, anti-aliased, "
    "low quality, watermark, text, signature"
)


def build_prompt(description: str, style_hints: str = "") -> str:
    extra = f", {style_hints}" if style_hints else ""
    return f"{STYLE_PREFIX}{description}{extra}"


def generate_image(
    description: str,
    width: int = 512,
    height: int = 256,
    style_hints: str = "",
    num_outputs: int = 1,
) -> list[str]:
    """
    Gera imagem(ns) no Replicate.
    Retorna lista de URLs das imagens geradas.
    """
    token = os.environ.get("REPLICATE_API_TOKEN")
    if not token:
        raise ValueError("REPLICATE_API_TOKEN não encontrado no ambiente.")

    prompt = build_prompt(description, style_hints)
    print(f"  Prompt: {prompt}")
    print(f"  Tamanho: {width}x{height}px")

    output = replicate.run(
        PIXEL_ART_MODEL,
        input={
            "prompt": prompt,
            "negative_prompt": NEGATIVE_PROMPT,
            "width": width,
            "height": height,
            "num_outputs": num_outputs,
            "num_inference_steps": 30,
            "guidance_scale": 7.5,
        },
    )

    # output pode ser lista de FileOutput ou URLs
    urls = []
    for item in output:
        if hasattr(item, "url"):
            urls.append(str(item.url))
        else:
            urls.append(str(item))

    return urls


def download_image(url: str, dest: Path) -> Path:
    """Baixa imagem de URL para dest."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    response = requests.get(url, timeout=30)
    response.raise_for_status()
    dest.write_bytes(response.content)
    return dest
