#!/usr/bin/env python3
# ============================================================
# AURA. — app para PC (ap-26): ícone do instalador e do app.
#
# Criado: 12/12/2026 (ap-26)
#
#   python3 desktop/scripts/gerar-icones.py
#
# Mesma origem dos ícones do PWA (scripts/gerar-icones-pwa.py):
# assets/Icon.png, a logo redonda com fundo transparente. Passo manual,
# rodado quando a logo muda; os arquivos ficam versionados em
# desktop/build/ (buildResources do electron-builder.yml):
#
#   icon.png   1024x1024  Linux e origem que o electron-builder aceita
#   icon.ico   16..256    Windows (instalador, atalho, barra de tarefas)
#   icon.icns  16..1024   Mac
#   appx/*.png            Microsoft Store (MSIX): blocos do menu Iniciar e
#                         logo da loja, sobre o palco escuro do Vidro
#                         (#04020f). Nomes e tamanhos que o electron-builder
#                         procura em build/appx/.
#
# A logo ocupa 90% do quadrado (respiro igual ao dos ícones do sistema) e
# o fundo continua transparente: a logo já é um disco escuro.
# Precisa do Pillow (`pip install pillow`).
# ============================================================
from pathlib import Path
from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent.parent
ORIGEM = RAIZ / "assets" / "Icon.png"
DESTINO = RAIZ / "desktop" / "build"
ESCALA = 0.90


def main() -> None:
    src = Image.open(ORIGEM).convert("RGBA")
    bbox = src.getbbox()
    logo = src.crop(bbox) if bbox else src
    lado = 1024
    tela = Image.new("RGBA", (lado, lado), (0, 0, 0, 0))
    alvo = int(round(lado * ESCALA))
    # A origem tem 624 px: sobe com LANCZOS, mantendo a proporção.
    fator = alvo / max(logo.width, logo.height)
    logo = logo.resize((round(logo.width * fator), round(logo.height * fator)), Image.LANCZOS)
    tela.alpha_composite(logo, ((lado - logo.width) // 2, (lado - logo.height) // 2))

    DESTINO.mkdir(parents=True, exist_ok=True)
    tela.save(DESTINO / "icon.png", optimize=True)
    # Tudo em BMP: o NSIS (ícone do instalador) recusa alguns .ico com PNG dentro.
    tela.save(DESTINO / "icon.ico", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)], bitmap_format="bmp")
    tela.save(DESTINO / "icon.icns")
    for nome in ("icon.png", "icon.ico", "icon.icns"):
        p = DESTINO / nome
        print(f"  {nome:10s} {p.stat().st_size:>9,} bytes")

    # Microsoft Store (12/12): (nome, largura, altura, fundo, fração da logo)
    appx = DESTINO / "appx"
    appx.mkdir(exist_ok=True)
    palco = (4, 2, 15, 255)
    vazio = (0, 0, 0, 0)
    for nome, w, h, fundo, frac in (
        ("StoreLogo.png", 50, 50, palco, 0.80),
        ("Square44x44Logo.png", 44, 44, vazio, 1.00),
        ("Square150x150Logo.png", 150, 150, palco, 0.60),
        ("Wide310x150Logo.png", 310, 150, palco, 0.60),
        ("LargeTile.png", 310, 310, palco, 0.55),
        ("SmallTile.png", 71, 71, palco, 0.70),
    ):
        bloco = Image.new("RGBA", (w, h), fundo)
        l = int(round(min(w, h) * frac))
        mini = tela.resize((l, l), Image.LANCZOS)
        bloco.alpha_composite(mini, ((w - l) // 2, (h - l) // 2))
        bloco.save(appx / nome, optimize=True)
        print(f"  appx/{nome:24s} {w}x{h}")


if __name__ == "__main__":
    main()
