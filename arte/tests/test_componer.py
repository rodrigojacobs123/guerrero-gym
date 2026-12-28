import json

import numpy as np
import pytest
from PIL import Image

from arte.componer import ErrorAlineacion, alinear, calcular_campo, componer, contorno_distinto, guardar
from arte.prueba import crear_prueba

CAPAS = {"delgado.webp", "musculoso.webp", "pelo.webp", "ojos.webp", "silueta.webp"}


@pytest.fixture(scope="module")
def prueba(tmp_path_factory):
    carpeta = tmp_path_factory.mktemp("arte")
    zonas = crear_prueba(carpeta)
    componer(carpeta, zonas)
    return carpeta, zonas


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
    rutas = sorted((carpeta / "final").glob("*.webp"))
    assert {r.name for r in rutas} == CAPAS
    assert {Image.open(r).size for r in rutas if r.name != "silueta.webp"} == {(1024, 1536)}
    # La silueta lleva aire alrededor y va a la mitad de tamaño.
    assert Image.open(carpeta / "final/silueta.webp").size == (635, 952)
    assert json.loads((carpeta / "final/zonas.json").read_text())["zonas"]["hombros"]


def test_los_parpados_solo_tapan_los_ojos(prueba):
    carpeta, zonas = prueba
    alfa = np.asarray(abrir(carpeta, "final/ojos.webp"))[..., 3]
    filas, columnas = np.nonzero(alfa)
    assert filas.min() / 1536 > zonas["cabeza"][1]
    assert filas.max() / 1536 < zonas["cabeza"][3]
    assert alfa.max() == 255


def test_pelo_y_cabeza_juntos_reconstruyen_el_original(prueba):
    carpeta, zonas = prueba
    armado = Image.alpha_composite(abrir(carpeta, "final/delgado.webp"), abrir(carpeta, "final/pelo.webp"))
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
    campo = json.loads((carpeta / "final/zonas.json").read_text())["campo"]
    base, fuerte = abrir(carpeta, "crudo/delgado.png"), abrir(carpeta, "final/musculoso.webp")
    assert contorno_distinto(base, fuerte, campo, zonas["pares"]) < 0.03


def copiar_prueba(origen, destino, nombre, cambio):
    (destino / "crudo").mkdir()
    for archivo in ("delgado", "musculoso", "ojos", "sin_pelo"):
        imagen = abrir(origen, f"crudo/{archivo}.png")
        (cambio(imagen) if archivo == nombre else imagen).save(destino / f"crudo/{archivo}.png")


def test_rechaza_un_brazo_en_otra_posicion(tmp_path, prueba):
    def subir_brazo(imagen):
        caja = (0, 480, 330, 900)
        brazo = imagen.crop(caja)
        imagen.paste((0, 0, 0, 0), caja)
        imagen.alpha_composite(brazo, (0, 400))
        return imagen

    copiar_prueba(prueba[0], tmp_path, "musculoso", subir_brazo)
    with pytest.raises(ErrorAlineacion, match="contorno"):
        componer(tmp_path, prueba[1])
    assert not (tmp_path / "final").exists()


@pytest.mark.parametrize("nombre", ["delgado", "musculoso", "ojos", "sin_pelo"])
def test_rechaza_un_fondo_opaco(nombre, tmp_path, prueba):
    def con_fondo(imagen):
        return Image.alpha_composite(Image.new("RGBA", imagen.size, "white"), imagen)

    copiar_prueba(prueba[0], tmp_path, nombre, con_fondo)
    with pytest.raises(ErrorAlineacion, match="fondo"):
        componer(tmp_path, prueba[1])


def test_las_partes_bloqueadas_llegan_a_la_app(tmp_path, prueba):
    copiar_prueba(prueba[0], tmp_path, "", None)
    abdomen = [[0.45, 0.35], [0.55, 0.35], [0.5, 0.45]]
    componer(tmp_path, {**prueba[1], "bloqueadas": [abdomen]})
    assert json.loads((tmp_path / "final/zonas.json").read_text())["bloqueadas"] == [abdomen]


def test_las_capas_ligeras_conservan_la_transparencia(tmp_path, prueba):
    capa = abrir(prueba[0], "crudo/delgado.png").rotate(7)
    ligera = Image.open(guardar(capa, tmp_path / "delgado.webp"))
    assert ligera.format == "WEBP"
    assert np.array_equal(np.asarray(ligera)[..., 3], np.asarray(capa)[..., 3])
    visible = np.asarray(capa)[..., 3] > 200
    assert np.abs(np.asarray(ligera, float) - np.asarray(capa, float))[visible].mean() < 3


def test_la_espalda_se_compone_sin_ojos(prueba):
    carpeta = prueba[0] / "espalda"
    rutas = componer(carpeta, json.loads((carpeta / "zonas.json").read_text()))
    assert {r.name for r in rutas} == CAPAS - {"ojos.webp"}
    assert not (carpeta / "crudo/ojos.png").exists()
