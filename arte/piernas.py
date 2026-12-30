"""Pega piernas nuevas, de la cintura hacia abajo, en una ilustración ya aprobada.

    python -m arte.piernas privado/arte/forma1

Lee piernas.json (rutas dentro de privado/ y marcas en píxeles) y reescribe crudo/. La primera vez guarda
los originales en crudo-pantalon/ y siempre parte de ellos, así que se puede repetir. Después van
arte.marcar y arte.componer.
"""

import json
import shutil
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from arte.componer import TAMANO, ErrorAlineacion, _mezclar, alinear, limpiar
from arte.generar import RAIZ

BORDE = 0.8  # apenas suaviza el corte: más, y se verían dos contornos
DORADO = np.array([242, 178, 50], np.float32) / 255


def _abrir(ruta: Path) -> Image.Image:
    if not ruta.exists():
        raise FileNotFoundError(f"Falta {ruta}")
    imagen = limpiar(Image.open(ruta).convert("RGBA"))
    return imagen if imagen.size == TAMANO else imagen.resize(TAMANO, Image.Resampling.LANCZOS)


def _mascara(poligonos) -> np.ndarray:
    dibujo = Image.new("L", TAMANO, 0)
    for poligono in poligonos:
        ImageDraw.Draw(dibujo).polygon([tuple(p) for p in poligono], fill=255)
    return np.asarray(dibujo.filter(ImageFilter.GaussianBlur(BORDE)), np.float32) / 255


def _mover(imagen: Image.Image, desfase) -> Image.Image:
    lienzo = Image.new("RGBA", imagen.size, (0, 0, 0, 0))
    lienzo.paste(imagen, tuple(desfase))
    return lienzo


def vestir(torso: Image.Image, piernas: Image.Image, region, encima, desfase=(0, 0)) -> Image.Image:
    """Dentro de `region` van las piernas; los adornos de `encima` y lo demás quedan del dibujo aprobado."""
    peso = _mascara([region]) * (1 - _mascara(encima))
    a, b = (np.asarray(i.convert("RGBA"), np.float32) for i in (torso, _mover(piernas, desfase)))
    nueva = np.asarray(_mezclar(a, b, peso))
    # Donde no manda ninguna pierna se copia el original, para que no cambie ni por redondeo.
    return Image.fromarray(np.where(peso[..., None] > 0, nueva, a.astype(np.uint8)), "RGBA")


def dorar(imagen: Image.Image, zonas) -> Image.Image:
    """El filo de luz azul pasa a dorado: las formas 4 a 6 lo llevan de un lado."""
    if not zonas:
        return imagen
    datos = np.asarray(imagen.convert("RGBA"), np.float32)
    rojo, azul = datos[..., 0], datos[..., 2]
    peso = (((azul - rojo) - 30) / 50).clip(0, 1) * _mascara(zonas)
    color = datos[..., :3] * (1 - peso[..., None]) + azul[..., None] * DORADO * peso[..., None]
    return Image.fromarray(np.dstack([color, datos[..., 3]]).round().astype(np.uint8), "RGBA")


def armar(carpeta: Path, privado: Path = RAIZ / "privado") -> dict[str, float]:
    """Devuelve qué tanto se parecen las dos versiones de cada par que hubo que alinear."""
    marcas = json.loads((carpeta / "piernas.json").read_text(encoding="utf-8"))
    crudo, originales = carpeta / "crudo", carpeta / "crudo-pantalon"
    if not originales.exists():
        shutil.copytree(crudo, originales)
        shutil.copy2(carpeta / "zonas.json", originales / "zonas.json")
    fijas = json.loads((originales / "zonas.json").read_text(encoding="utf-8"))["fijas"]
    ancho, alto = TAMANO
    anclas = [[x0 / ancho, y0 / alto, x1 / ancho, y1 / alto] for x0, y0, x1, y1 in marcas["anclas"]]

    delgadas = _abrir(privado / marcas["delgadas"])
    musculosas, parecido = alinear(delgadas, _abrir(privado / marcas["musculosas"]), anclas)
    base = _abrir(originales / "delgado.png")
    parecidos = {"piernas": parecido}
    listas = {}
    for nombre in ("delgado", "musculoso", "ojos", "sin_pelo"):
        ruta = originales / f"{nombre}.png"
        if nombre == "ojos" and not ruta.exists():
            continue  # de espaldas no hay ojos
        torso = base
        if nombre != "delgado":
            # Sin pelo la cabeza sí cambia: se alinea con las demás zonas fijas.
            torso, parecidos[nombre] = alinear(base, _abrir(ruta), fijas[1:] if nombre == "sin_pelo" else fijas)
        nuevas = dorar(musculosas if nombre == "musculoso" else delgadas, marcas.get("dorado", []))
        listas[nombre] = vestir(torso, nuevas, marcas["region"], marcas.get("encima", []), marcas.get("desfase", (0, 0)))
    for nombre, imagen in listas.items():
        imagen.save(crudo / f"{nombre}.png")
    return parecidos


def main() -> None:
    try:
        parecidos = armar(Path(sys.argv[1]))
    except (ErrorAlineacion, FileNotFoundError) as error:
        sys.exit(str(error))
    print("Piernas listas. Parecido al alinear: " + ", ".join(f"{n} {p:.3f}" for n, p in parecidos.items()))


if __name__ == "__main__":
    main()
