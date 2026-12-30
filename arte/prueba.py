"""Dibuja un maniquí inventado para probar la animación sin gastar en imágenes.

    python -m arte.prueba privado/arte/prueba
"""

import json
import sys
from math import cos, radians, sin
from pathlib import Path

from PIL import Image, ImageDraw

ANCHO, ALTO, CENTRO = 1024, 1536, 512
S = 2  # se dibuja al doble y se reduce, para tener orillas suaves
PIEL, SOMBRA, LINEA = (196, 140, 104), (158, 104, 78), (28, 20, 30)
TELA, VENDA, PELO = (30, 34, 52), (70, 74, 92), (44, 30, 28)


def _punto(x, y):
    return (x * S, y * S)


def _poligono(d, puntos, color, linea=5):
    escalados = [_punto(*p) for p in puntos]
    d.polygon(escalados, fill=color)
    d.line([*escalados, escalados[0], escalados[1]], fill=LINEA, width=linea * S, joint="curve")


def _elipse(d, x, y, rx, ry, color, linea=5):
    d.ellipse([*_punto(x - rx, y - ry), *_punto(x + rx, y + ry)], fill=color, outline=LINEA, width=linea * S)


def _tramo(d, a, b, grosor, color):
    for ancho, tono in ((grosor + 10, LINEA), (grosor, color)):
        d.line([_punto(*a), _punto(*b)], fill=tono, width=int(ancho * S))
        for x, y in (a, b):
            r = ancho / 2
            d.ellipse([*_punto(x - r, y - r), *_punto(x + r, y + r)], fill=tono)


# Media pierna medida desde su eje: altura, mitad del ancho delgada y musculosa.
PIERNA = [(740, 54, 54), (850, 46, 58), (960, 40, 56), (1080, 33, 38), (1200, 36, 52), (1320, 28, 34), (1400, 26, 26)]
ALTURA_PANTALON = 960


def _eje(y):
    return 58 + 72 * (y - 740) / 660


def dibujar(musculo: float, ojos_abiertos=True, con_pelo=True, de_espaldas=False) -> Image.Image:
    v = lambda delgado, fuerte: delgado + (fuerte - delgado) * musculo
    imagen = Image.new("RGBA", (ANCHO * S, ALTO * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(imagen)

    for lado in (-1, 1):  # pies fijos; muslo y pantorrilla crecen
        _elipse(d, CENTRO + lado * 135, 1418, 58, 26, PIEL)
        for hasta, color in ((1400, PIEL if lado < 0 else SOMBRA), (ALTURA_PANTALON, TELA)):
            tramo = [(y, v(a, b)) for y, a, b in PIERNA if y <= hasta]
            _poligono(d, [(CENTRO + lado * (_eje(y) - m), y) for y, m in tramo]
                      + [(CENTRO + lado * (_eje(y) + m), y) for y, m in reversed(tramo)], color)

    cuello, hombro, dorsal = v(38, 52), v(158, 182), v(140, 184)
    _poligono(d, [(CENTRO - cuello, 270), (CENTRO + cuello, 270), (CENTRO + hombro, v(362, 346)),
                  (CENTRO + dorsal, 500), (CENTRO + 102, 745), (CENTRO - 102, 745),
                  (CENTRO - dorsal, 500), (CENTRO - hombro, v(362, 346))], PIEL)
    if de_espaldas:
        for lado in (-1, 1):  # dorsales y columna
            _elipse(d, CENTRO + lado * v(62, 78), 500, v(52, 72), v(80, 96), PIEL if lado < 0 else SOMBRA, 4)
        d.line([_punto(CENTRO, 300), _punto(CENTRO, 725)], fill=LINEA, width=5 * S)
    else:
        for lado in (-1, 1):  # pecho
            _elipse(d, CENTRO + lado * v(62, 78), 440, v(58, 82), v(44, 60), PIEL if lado < 0 else SOMBRA, 4)
        for fila in range(3):  # abdomen
            for lado in (-1, 1):
                _elipse(d, CENTRO + lado * 30, 565 + fila * 56, 27, 24, PIEL if lado < 0 else SOMBRA, 3)
    _poligono(d, [(CENTRO - 112, 728), (CENTRO + 112, 728), (CENTRO + 114, 772), (CENTRO - 114, 772)], VENDA)

    for lado in (-1, 1):
        tono = PIEL if lado < 0 else SOMBRA
        codo, mano = (CENTRO + lado * 282, 612), (CENTRO + lado * 318, 800)
        _tramo(d, codo, mano, v(46, 64), tono)
        _tramo(d, (CENTRO + lado * v(146, 178), 410), codo, v(56, 86), tono)
        _tramo(d, (CENTRO + lado * 311, 765), mano, 58, VENDA)
        _elipse(d, CENTRO + lado * v(168, 190), 398, v(50, 78), v(60, 84), tono)

    if con_pelo:
        _elipse(d, CENTRO, 176, 92, 104, PELO)
    _elipse(d, CENTRO, 192, 74, 92, PIEL)
    if de_espaldas:
        if con_pelo:
            _elipse(d, CENTRO, 160, 84, 96, PELO)
        return imagen.resize((ANCHO, ALTO), Image.Resampling.LANCZOS)
    for lado in (-1, 1):
        x = CENTRO + lado * 30
        d.line([_punto(x - 18, 172), _punto(x + 18, 170)], fill=LINEA, width=7 * S)
        if ojos_abiertos:
            _elipse(d, x, 194, 16, 9, (245, 245, 245), 3)
            _elipse(d, x, 194, 6, 7, (50, 34, 28), 2)
        else:
            d.line([_punto(x - 16, 197), _punto(x + 16, 197)], fill=LINEA, width=5 * S)
    d.line([_punto(CENTRO, 205), _punto(CENTRO + 6, 226), _punto(CENTRO - 4, 228)], fill=LINEA, width=3 * S)
    d.line([_punto(CENTRO - 20, 250), _punto(CENTRO + 20, 249)], fill=LINEA, width=4 * S)
    if con_pelo:
        _poligono(d, [(424, 190), (428, 110), (470, 66), (530, 58), (588, 88), (602, 188), (580, 140),
                      (548, 150), (520, 122), (488, 152), (456, 134)], PELO)
    return imagen.resize((ANCHO, ALTO), Image.Resampling.LANCZOS)


def _n(x, y):
    return [round(x / ANCHO, 4), round(y / ALTO, 4)]


def _exacto(x, y):
    return [x / ANCHO, y / ALTO]


def _espejo(puntos):
    return [[_n(CENTRO + lado * x, y) for x, y in puntos] for lado in (-1, 1)]


def zonas_de_prueba() -> dict:
    contorno = [  # (delgado) -> (musculoso), medido desde el centro
        ((38, 272), (52, 272)), ((74, 298), (91, 293)),  # cuello y trapecio
        ((62, 396), (78, 380)), ((62, 484), (78, 500)), ((62, 440), (78, 440)),  # pecho
        ((142, 500), (171, 546)), ((127, 600), (143, 627)), ((104, 720), (107, 725)),  # dorsal
        ((146, 466), (179, 518)), ((205, 441), (252, 449)),  # axila y unión del hombro con el brazo
        ((57, 565), (57, 565)), ((57, 677), (57, 677)), ((0, 440), (0, 440)), ((0, 340), (0, 340)),
    ]
    for grado in (0, 90, 180, 225, 270, 315):  # deltoide
        c, s = cos(radians(grado)), sin(radians(grado))
        contorno.append(((168 + 50 * c, 398 + 60 * s), (190 + 78 * c, 398 + 84 * s)))
    for orilla in (-1, 1):  # brazo y antebrazo
        for t in (0.42, 0.7):
            # La axila y la unión con el hombro quedan más abajo en el musculoso.
            f = 0.30 + (t - 0.23) * 0.91 if orilla > 0 else 0.42 + (t - 0.18) * 0.707
            contorno.append((
                (146 + 136 * t + orilla * 27, 410 + 202 * t - orilla * 18),
                (178 + 104 * f + orilla * 43, 410 + 202 * f - orilla * 22),
            ))
        for t in (0.25, 0.55):
            x, y = 282 + 36 * t, 612 + 188 * t
            contorno.append(((x + orilla * 28, y - orilla * 5), (x + orilla * 37, y - orilla * 7)))
        contorno.append(((311 + orilla * 33, 770), (311 + orilla * 33, 770)))
    contorno.append(((318, 832), (318, 832)))
    for y, delgada, fuerte in PIERNA:
        for orilla in (-1, 1):
            contorno.append(((_eje(y) + orilla * delgada, y), (_eje(y) + orilla * fuerte, y)))
    return {
        "cabeza": [*_n(416, 54), *_n(608, 284)],
        "fijas": [[*_n(410, 50), *_n(614, 266)], [*_n(455, 545), *_n(569, 770)], [*_n(330, 1400), *_n(694, 1450)]],
        "zonas": {
            "trapecio": _espejo([(66, 304), (100, 288), (138, 316), (132, 345), (96, 372), (58, 352)]),
            "hombros": _espejo([(146, 318), (200, 306), (276, 340), (278, 425), (204, 472), (146, 452)]),
            "pecho": _espejo([(6, 392), (100, 386), (132, 420), (124, 462), (92, 486), (10, 490)]),
            "espalda": _espejo([(84, 520), (150, 506), (166, 560), (146, 640), (115, 700), (84, 690)]),
            "triceps": _espejo([(208, 478), (282, 432), (352, 556), (288, 600)]),
            "biceps": _espejo([(200, 482), (280, 604), (226, 632), (164, 508)]),
            "antebrazo": _espejo([(236, 648), (352, 590), (376, 740), (268, 760)]),
            "piernas": _espejo([(24, 840), (118, 840), (134, 960), (150, 1200), (146, 1330), (100, 1330), (62, 1080), (36, 960)]),
        },
        "pares": [
            {"de": _exacto(CENTRO + lado * a[0], a[1]), "a": _exacto(CENTRO + lado * b[0], b[1])}
            for a, b in contorno for lado in (-1, 1)
        ],
        "pelo": [_n(400, 40), _n(624, 40), _n(624, 200), _n(596, 290), _n(428, 290), _n(400, 200)],
        "ojos": [_n(458, 180), _n(566, 180), _n(566, 210), _n(458, 210)],
    }


def zonas_de_espalda() -> dict:
    zonas = zonas_de_prueba()
    for del_frente in ("pecho", "biceps"):
        del zonas["zonas"][del_frente]
    del zonas["ojos"]
    zonas["zonas"]["espalda"] = _espejo([(6, 430), (118, 420), (150, 506), (166, 560), (146, 640), (115, 700), (6, 690)])
    zonas["zonas"]["triceps"] = _espejo([(208, 478), (282, 432), (352, 556), (288, 602), (226, 632), (176, 508)])
    return zonas


def _guardar(carpeta: Path, zonas: dict, de_espaldas: bool) -> None:
    crudo = carpeta / "crudo"
    crudo.mkdir(parents=True, exist_ok=True)
    dibujar(0, de_espaldas=de_espaldas).save(crudo / "delgado.png")
    dibujar(1, de_espaldas=de_espaldas).save(crudo / "musculoso.png")
    dibujar(0, con_pelo=False, de_espaldas=de_espaldas).save(crudo / "sin_pelo.png")
    if not de_espaldas:
        dibujar(0, ojos_abiertos=False).save(crudo / "ojos.png")
    (carpeta / "zonas.json").write_text(json.dumps(zonas, indent=1), encoding="utf-8")


def crear_prueba(carpeta: Path) -> dict:
    zonas = zonas_de_prueba()
    _guardar(carpeta, zonas, de_espaldas=False)
    _guardar(carpeta / "espalda", zonas_de_espalda(), de_espaldas=True)
    return zonas


if __name__ == "__main__":
    from arte.componer import componer

    destino = Path(sys.argv[1])
    componer(destino, crear_prueba(destino))
    componer(destino / "espalda", zonas_de_espalda())
    print(f"Arte de prueba en {destino / 'final'}")
