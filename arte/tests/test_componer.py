import json

import cv2
import numpy as np
import pytest
from PIL import Image

from arte.componer import ErrorAlineacion, alinear, calcular_campo, componer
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
    assert {Image.open(r).size for r in rutas if r.name != "silueta.png"} == {(1024, 1536)}
    # La silueta lleva aire alrededor y va a la mitad de tamaño.
    assert Image.open(carpeta / "final/silueta.png").size == (635, 952)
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


def test_el_campo_une_los_contornos_y_no_mueve_lo_fijo():
    zonas = {
        "fijas": [[0.4, 0.0, 0.6, 0.15], [0.3, 0.6, 0.7, 0.9]],
        "pares": [{"de": [0.3, 0.3], "a": [0.25, 0.28]}, {"de": [0.7, 0.3], "a": [0.75, 0.28]}],
    }
    campo = calcular_campo(zonas, cols=20, filas=20)
    datos = np.array(campo["datos"]).reshape(21, 21, 2)
    assert datos[6, 6] == pytest.approx([-0.05, -0.02], abs=0.002)
    assert datos[6, 14] == pytest.approx([0.05, -0.02], abs=0.002)
    assert np.abs(datos[0:4, 8:13]).max() < 0.003  # cabeza
    assert np.abs(datos[12:19, 6:15]).max() < 0.003  # piernas


def test_el_musculo_a_la_mitad_no_deja_doble_contorno(prueba):
    """Lleva la musculosa a la forma delgada: ambas siluetas deben coincidir."""
    carpeta, zonas = prueba
    componer(carpeta, zonas)
    final = json.loads((carpeta / "final/zonas.json").read_text())["campo"]
    campo = np.array(final["datos"], np.float32).reshape(final["filas"] + 1, final["cols"] + 1, 2)
    xs, ys = np.meshgrid(np.arange(1024, dtype=np.float32), np.arange(1536, dtype=np.float32))
    grande = cv2.remap(campo, xs / 1023 * final["cols"], ys / 1535 * final["filas"], cv2.INTER_LINEAR)
    fuerte = np.asarray(abrir(carpeta, "final/musculoso.png"))[..., 3].astype(np.float32)
    traida = cv2.remap(fuerte, xs + grande[..., 0] * 1024, ys + grande[..., 1] * 1536, cv2.INTER_LINEAR)
    delgada = np.asarray(abrir(carpeta, "crudo/delgado.png"))[..., 3].astype(np.float32)
    torso = slice(280, 780)
    distinto = (np.abs(traida - delgada)[torso] > 128).sum() / (delgada[torso] > 128).sum()
    assert distinto < 0.03
