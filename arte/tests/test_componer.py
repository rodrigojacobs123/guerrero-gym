import json

import numpy as np
import pytest
from PIL import Image

from arte.componer import ErrorAlineacion, alinear, componer
from arte.prueba import crear_prueba

CAPAS = {"delgado.png", "musculoso.png", "pelo.png", "ojos.png", "silueta.png"}


@pytest.fixture(scope="module")
def prueba(tmp_path_factory):
    carpeta = tmp_path_factory.mktemp("arte")
    return carpeta, crear_prueba(carpeta)


def abrir(carpeta, nombre):
    return Image.open(carpeta / nombre).convert("RGBA")


def desplazar(imagen, x, y):
    lienzo = Image.new("RGBA", imagen.size, (0, 0, 0, 0))
    lienzo.paste(imagen, (x, y))
    return lienzo


def recorte(imagen, caja):
    ancho, alto = imagen.size
    x0, y0, x1, y1 = caja
    datos = np.asarray(imagen.convert("RGBA"), dtype=float)
    return datos[int(y0 * alto) : int(y1 * alto), int(x0 * ancho) : int(x1 * ancho)]


def test_alinea_un_desplazamiento(prueba):
    carpeta, zonas = prueba
    base = abrir(carpeta, "crudo/delgado.png")
    corregida, parecido = alinear(base, desplazar(base, 12, -8), zonas["fijas"])
    diferencia = np.abs(recorte(base, zonas["cabeza"]) - recorte(corregida, zonas["cabeza"])).mean()
    assert diferencia < 3
    assert parecido > 0.95


def test_rechaza_otra_pose(prueba):
    carpeta, zonas = prueba
    base = abrir(carpeta, "crudo/delgado.png")
    otro = base.rotate(35).transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    with pytest.raises(ErrorAlineacion):
        alinear(base, otro, zonas["fijas"])


def test_componer_entrega_capas_iguales(prueba):
    carpeta, zonas = prueba
    rutas = componer(carpeta, zonas)
    assert {r.name for r in rutas} == CAPAS
    assert {Image.open(r).size for r in rutas} == {(1024, 1536)}
    assert json.loads((carpeta / "final/zonas.json").read_text())["zonas"]["hombros"]


def test_los_parpados_solo_tapan_los_ojos(prueba):
    carpeta, zonas = prueba
    componer(carpeta, zonas)
    alfa = np.asarray(abrir(carpeta, "final/ojos.png"))[..., 3]
    filas, columnas = np.nonzero(alfa)
    assert filas.min() / 1536 > zonas["cabeza"][1]
    assert filas.max() / 1536 < zonas["cabeza"][3]
    assert alfa.max() == 255


def test_pelo_y_cabeza_juntos_reconstruyen_el_original(prueba):
    carpeta, zonas = prueba
    componer(carpeta, zonas)
    armado = Image.alpha_composite(abrir(carpeta, "final/delgado.png"), abrir(carpeta, "final/pelo.png"))
    original = abrir(carpeta, "crudo/delgado.png")
    diferencia = np.abs(recorte(armado, zonas["cabeza"]) - recorte(original, zonas["cabeza"])).mean()
    assert diferencia < 4


def test_falta_una_version(tmp_path, prueba):
    with pytest.raises(FileNotFoundError, match="musculoso.png"):
        (tmp_path / "crudo").mkdir()
        abrir(prueba[0], "crudo/delgado.png").save(tmp_path / "crudo/delgado.png")
        componer(tmp_path, prueba[1])
