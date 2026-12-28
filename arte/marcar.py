"""Convierte unas cuantas marcas hechas a mano en los puntos que necesita la animación.

    python -m arte.marcar privado/arte/forma1

Lee marcas.json (en píxeles de la ilustración) y crudo/; escribe zonas.json.
"""

import json
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from arte.componer import TAMANO, alinear, limpiar

LEJOS = 14


class MarcaLejana(ValueError):
    """Una marca de contorno no cae sobre la orilla de la figura."""


def _contorno(imagen: Image.Image) -> np.ndarray:
    solido = (np.asarray(imagen)[..., 3] > 128).astype(np.uint8)
    contornos, _ = cv2.findContours(solido, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    return max(contornos, key=len)[:, 0, :].astype(float)


def _tramo(contorno: np.ndarray, desde, hasta) -> np.ndarray:
    """El camino más corto por el contorno entre dos marcas."""
    indices = []
    for marca in (desde, hasta):
        distancias = np.linalg.norm(contorno - marca, axis=1)
        if distancias.min() > LEJOS:
            raise MarcaLejana(
                f"La marca ({marca[0]:g}, {marca[1]:g}) quedó lejos del contorno, a {distancias.min():.0f} px. "
                "Acércala a la orilla de la figura en marcas.json."
            )
        indices.append(int(distancias.argmin()))
    i, j = indices
    n = len(contorno)
    if (j - i) % n <= (i - j) % n:
        return contorno[np.arange(i, i + (j - i) % n + 1) % n]
    return contorno[np.arange(i, i - (i - j) % n - 1, -1) % n]


def _repartir(tramo: np.ndarray, partes: int) -> np.ndarray:
    avance = np.r_[0, np.linalg.norm(np.diff(tramo, axis=0), axis=1).cumsum()]
    donde = np.linspace(0, avance[-1], partes + 1)
    return np.column_stack([np.interp(donde, avance, tramo[:, k]) for k in (0, 1)])


def pares_de_contorno(delgado: Image.Image, musculoso: Image.Image, tramos, paso: int = 22) -> list[dict]:
    """Cada tramo es una lista de marcas [punto delgado, punto musculoso] a lo largo de una orilla."""
    a, b = _contorno(delgado), _contorno(musculoso)
    tamano = np.array(delgado.size, float)
    pares = []
    for tramo in tramos:
        for (a0, b0), (a1, b1) in zip(tramo, tramo[1:]):
            camino_a, camino_b = _tramo(a, a0, a1), _tramo(b, b0, b1)
            partes = max(1, round(max(len(camino_a), len(camino_b)) / paso))
            for de, hacia in zip(_repartir(camino_a, partes), _repartir(camino_b, partes)):
                pares.append({"de": (de / tamano).tolist(), "a": (hacia / tamano).tolist()})
    return list({tuple(p["de"]): p for p in pares}.values())


def main() -> None:
    carpeta = Path(sys.argv[1])
    marcas = json.loads((carpeta / "marcas.json").read_text(encoding="utf-8"))
    ancho, alto = TAMANO

    def punto(p):
        return [p[0] / ancho, p[1] / alto]

    def caja(c):
        return [c[0] / ancho, c[1] / alto, c[2] / ancho, c[3] / alto]

    fijas = [caja(c) for c in marcas["fijas"]]
    base = limpiar(Image.open(carpeta / "crudo/delgado.png"))
    musculoso, _ = alinear(base, limpiar(Image.open(carpeta / "crudo/musculoso.png")), fijas)
    try:
        pares = pares_de_contorno(base, musculoso, marcas["contornos"])
    except MarcaLejana as error:
        sys.exit(str(error))
    pares += [{"de": punto(de), "a": punto(a)} for de, a in marcas["puntos"]]
    zonas = {
        "cabeza": caja(marcas["cabeza"]),
        "fijas": fijas,
        "pelo": [punto(p) for p in marcas["pelo"]],
        **({"ojos": [punto(p) for p in marcas["ojos"]]} if "ojos" in marcas else {}),
        "zonas": {z: [[punto(p) for p in poligono] for poligono in ps] for z, ps in marcas["zonas"].items()},
        "bloqueadas": [[punto(p) for p in poligono] for poligono in marcas.get("bloqueadas", [])],
        "pares": pares,
    }
    (carpeta / "zonas.json").write_text(json.dumps(zonas), encoding="utf-8")
    print(f"{len(pares)} pares de puntos en {carpeta / 'zonas.json'}")


if __name__ == "__main__":
    main()
