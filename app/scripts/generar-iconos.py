"""Genera el ícono de la app, el ícono de avisos y la pantalla de inicio a partir del logo.

Uso:  python3 scripts/generar-iconos.py recursos/logo.jpg
Requiere Pillow (pip install pillow).
"""
import os
import sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter

AQUI = os.path.dirname(os.path.abspath(__file__))
RES = os.path.join(AQUI, "..", "android", "app", "src", "main", "res")
FONDO = (9, 22, 41)          # azul marino del logo (#091629)
FONDO_HEX = "#091629"

DENSIDADES = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}


def cargar_logo(ruta):
    """Devuelve el logo recortado con fondo transparente (RGBA)."""
    im = Image.open(ruta).convert("RGB")
    fondo = Image.new("RGB", im.size, FONDO)
    dif = ImageChops.difference(im, fondo).convert("L")
    # Alfa suave: lo que se parece al fondo se vuelve transparente
    alfa = dif.point(lambda v: 0 if v < 18 else (255 if v > 70 else int((v - 18) * 255 / 52)))
    caja = alfa.point(lambda v: 255 if v > 40 else 0).getbbox()
    logo = im.convert("RGBA")
    logo.putalpha(alfa)
    return logo.crop(caja)


def centrar(logo, lado, proporcion, fondo=None):
    """Pone el logo centrado en un cuadrado de `lado` px ocupando `proporcion` del ancho."""
    lienzo = Image.new("RGBA", (lado, lado), fondo + (255,) if fondo else (0, 0, 0, 0))
    escala = (lado * proporcion) / max(logo.size)
    tam = (max(1, round(logo.width * escala)), max(1, round(logo.height * escala)))
    chico = logo.resize(tam, Image.LANCZOS)
    lienzo.alpha_composite(chico, ((lado - tam[0]) // 2, (lado - tam[1]) // 2))
    return lienzo


def mascara_redonda(img, radio_frac=0.5):
    lado = img.width
    m = Image.new("L", (lado * 4, lado * 4), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, lado * 4 - 1, lado * 4 - 1], radius=int(lado * 4 * radio_frac), fill=255)
    m = m.resize((lado, lado), Image.LANCZOS)
    out = img.copy()
    out.putalpha(ImageChops.multiply(out.getchannel("A"), m))
    return out


def guardar(img, *partes):
    ruta = os.path.join(RES, *partes)
    os.makedirs(os.path.dirname(ruta), exist_ok=True)
    img.save(ruta, optimize=True)


def main(ruta_logo):
    logo = cargar_logo(ruta_logo)

    for nombre, f in DENSIDADES.items():
        # Ícono clásico (cuadrado redondeado) y redondo: 48dp
        guardar(mascara_redonda(centrar(logo, round(48 * f), 0.70, FONDO), 0.22), f"mipmap-{nombre}", "ic_launcher.png")
        guardar(mascara_redonda(centrar(logo, round(48 * f), 0.60, FONDO), 0.5), f"mipmap-{nombre}", "ic_launcher_round.png")
        # Ícono adaptable (Android 8+): capa frontal de 108dp, logo dentro de la zona segura
        guardar(centrar(logo, round(108 * f), 0.47), f"mipmap-{nombre}", "ic_launcher_foreground.png")
        # Ícono pequeño de avisos: silueta blanca de 24dp
        lado = round(24 * f)
        silueta = centrar(logo, lado, 0.92)
        blanco = Image.new("RGBA", silueta.size, (255, 255, 255, 0))
        blanco.putalpha(silueta.getchannel("A"))
        guardar(blanco, f"drawable-{nombre}", "ic_stat_montenegro.png")

    # Pantalla de inicio (splash) en vertical y horizontal
    tamanos = {
        "drawable": (480, 320),
        "drawable-land-mdpi": (480, 320), "drawable-land-hdpi": (800, 480), "drawable-land-xhdpi": (1280, 720),
        "drawable-land-xxhdpi": (1600, 960), "drawable-land-xxxhdpi": (1920, 1280),
        "drawable-port-mdpi": (320, 480), "drawable-port-hdpi": (480, 800), "drawable-port-xhdpi": (720, 1280),
        "drawable-port-xxhdpi": (960, 1600), "drawable-port-xxxhdpi": (1280, 1920),
    }
    for carpeta, (w, h) in tamanos.items():
        lienzo = Image.new("RGBA", (w, h), FONDO + (255,))
        lado = int(min(w, h) * 0.42)
        marca = centrar(logo, lado, 1.0)
        lienzo.alpha_composite(marca, ((w - lado) // 2, (h - lado) // 2))
        guardar(lienzo.convert("RGB"), carpeta, "splash.png")

    # Color de fondo del ícono adaptable
    with open(os.path.join(RES, "values", "ic_launcher_background.xml"), "w", encoding="utf-8") as fh:
        fh.write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
                 f'    <color name="ic_launcher_background">{FONDO_HEX}</color>\n</resources>\n')

    # Vista previa para revisar
    prev = Image.new("RGBA", (600, 220), (240, 240, 240, 255))
    for i, (r, p) in enumerate([(0.22, 0.70), (0.5, 0.60)]):
        prev.alpha_composite(mascara_redonda(centrar(logo, 192, p, FONDO), r), (20 + i * 210, 14))
    prev.alpha_composite(centrar(logo, 160, 0.92), (430, 30))
    prev.save(os.path.join(AQUI, "..", "recursos", "vista-previa-iconos.png"))
    print("Íconos generados.")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else os.path.join(AQUI, "..", "recursos", "logo.jpg"))
