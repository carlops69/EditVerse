"""Genera el icono de EditVerse desde originales/Editverse_icono.webp.

La imagen original (1024x1024) trae la pastilla sobre fondo oscuro: se recorta
la pastilla (caja medida 203..821, radio ~100) y se deja transparente el
exterior de las esquinas. Salidas: assets/icon.ico (multi-tamano),
assets/icon-512.png, assets/icon-256.png y src/.../assets/icon.png.
El logo completo se convierte a src/.../assets/logo.png (768px).

Uso: python create-icon.py   (requiere Pillow)
"""

import os

from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC_ICON = os.path.join(ROOT, "originales", "Editverse_icono.webp")
SRC_LOGO = os.path.join(ROOT, "originales", "Editverse_logo.webp")
ASSETS = os.path.join(ROOT, "assets")
APP_ASSETS = os.path.join(ROOT, "src", "renderer", "src", "assets")

BOX = (203, 203, 821, 821)  # pastilla medida sobre el original de 1024
RADIUS = 100


def squircle_master() -> Image.Image:
    img = Image.open(SRC_ICON).convert("RGBA").crop(BOX)
    mask = Image.new("L", img.size, 0)
    d = ImageDraw.Draw(mask)
    w, h = img.size
    d.rounded_rectangle([2, 2, w - 3, h - 3], radius=RADIUS, fill=255)
    img.putalpha(mask)
    return img


def main() -> None:
    master = squircle_master()
    master.resize((512, 512), Image.LANCZOS).save(os.path.join(ASSETS, "icon-512.png"))
    master.resize((256, 256), Image.LANCZOS).save(os.path.join(ASSETS, "icon-256.png"))
    sizes = [(s, s) for s in (16, 20, 24, 32, 40, 48, 64, 128, 256)]
    master.resize((512, 512), Image.LANCZOS).save(
        os.path.join(ASSETS, "icon.ico"), format="ICO", sizes=sizes
    )
    os.makedirs(APP_ASSETS, exist_ok=True)
    master.resize((256, 256), Image.LANCZOS).save(os.path.join(APP_ASSETS, "icon.png"))
    logo = Image.open(SRC_LOGO).convert("RGB")
    logo.resize((768, 768), Image.LANCZOS).save(os.path.join(APP_ASSETS, "logo.png"))
    print("icon.ico + icon-512/256.png + app icon.png/logo.png generados")


if __name__ == "__main__":
    main()
