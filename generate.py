#!/usr/bin/env python3
"""
Asset Manager — CLI
Uso:
  python generate.py "horse-drawn cart with merchant driver and goods" \
    --name merchant_cart_full \
    --project merchants-of-vercel \
    --width 96 --height 48 \
    --palette palettes/merchants-of-vercel.json
"""

import argparse
import sys
import tempfile
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()

from src.generator import generate_image, download_image
from src.processor import process
from src import catalog as cat_module

OUTPUT_DIR = Path(__file__).parent / "output"


def main():
    parser = argparse.ArgumentParser(description="Gera pixel art via Replicate")
    parser.add_argument("description", help="Descrição do asset em inglês")
    parser.add_argument("--name",    required=True, help="Nome do arquivo (sem extensão)")
    parser.add_argument("--project", required=True, help="Projeto destino (ex: merchants-of-vercel)")
    parser.add_argument("--width",   type=int, default=64,  help="Largura nativa em pixels (default: 64)")
    parser.add_argument("--height",  type=int, default=48,  help="Altura nativa em pixels (default: 48)")
    parser.add_argument("--palette", default=None, help="Caminho para paleta JSON")
    parser.add_argument("--style",   default="", help="Hints adicionais de estilo")
    parser.add_argument("--no-remove-bg", action="store_true", help="Não remover fundo branco")
    parser.add_argument("--preview-scale", type=int, default=4, help="Escala do preview (default: 4)")
    args = parser.parse_args()

    print(f"\n🎨 Gerando: {args.description}")
    print(f"   Projeto : {args.project}")
    print(f"   Nome    : {args.name}")
    print(f"   Tamanho : {args.width}x{args.height}px nativo\n")

    # 1. Gera imagem no Replicate
    print("⏳ Chamando Replicate...")
    try:
        urls = generate_image(
            description=args.description,
            width=max(args.width * 8, 512),   # gera em alta res, depois downscala
            height=max(args.height * 8, 256),
            style_hints=args.style,
        )
    except Exception as e:
        print(f"❌ Erro ao gerar: {e}")
        sys.exit(1)

    print(f"✓ {len(urls)} imagem(ns) gerada(s)\n")

    palette_path = Path(args.palette) if args.palette else None
    catalog = cat_module.load()

    for i, url in enumerate(urls):
        suffix = f"_{i+1}" if len(urls) > 1 else ""
        name = f"{args.name}{suffix}"

        native_path  = OUTPUT_DIR / args.project / f"{name}.png"
        preview_path = OUTPUT_DIR / args.project / f"{name}_preview.png"

        # 2. Baixa imagem bruta para temp
        print(f"⬇️  Baixando imagem {i+1}...")
        with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp:
            tmp_path = Path(tmp.name)

        download_image(url, tmp_path)
        print(f"✓ Baixada\n")

        # 3. Processa (resize + paleta + preview)
        print("🔧 Pós-processando...")
        process(
            source=tmp_path,
            output_native=native_path,
            output_preview=preview_path,
            native_width=args.width,
            native_height=args.height,
            palette_path=palette_path,
            preview_scale=args.preview_scale,
            remove_bg=not args.no_remove_bg,
        )
        tmp_path.unlink(missing_ok=True)

        # 4. Cataloga
        entry = cat_module.add(
            catalog,
            name=name,
            project=args.project,
            description=args.description,
            native_path=str(native_path),
            preview_path=str(preview_path),
            width=args.width,
            height=args.height,
            palette=args.palette,
            prompt_used=args.description,
        )
        cat_module.save(catalog)

        print(f"\n✅ Asset salvo!")
        print(f"   Nativo  : {native_path}")
        print(f"   Preview : {preview_path}")
        print(f"   ID      : {entry['id']}\n")


if __name__ == "__main__":
    main()
