import json

import numpy as np
import pytest
from PIL import Image, ImageDraw

from arte import piernas
from arte.componer import limpiar
from arte.piernas import dorar, vestir
from arte.prueba import crear_prueba

REGION = [[300, 760], [724, 760], [724, 1500], [300, 1500]]
CINTA = [[560, 740], [600, 740], [600, 900], [560, 900]]
VARIANTES = ("delgado", "musculoso", "ojos", "sin_pelo")


def datos(imagen):
    return np.asarray(imagen.convert("RGBA"))


def abrir(ruta):
    return datos(Image.open(ruta))


@pytest.fixture
def forma(tmp_path):
    """Una forma ya compuesta con su pantalón y unas piernas nuevas de otro color."""
    carpeta = tmp_path / "arte/forma9"
    zonas = crear_prueba(carpeta)
    (tmp_path / "nuevas").mkdir()
    for nombre, color in (("delgadas", (200, 60, 60)), ("musculosas", (60, 200, 60))):
        base = Image.open(carpeta / "crudo/delgado.png").convert("RGBA")
        ImageDraw.Draw(base).rectangle((420, 900, 600, 1300), fill=(*color, 255))
        base.save(tmp_path / f"nuevas/{nombre}.png")
    ancla = [[416, 54, 608, 284], [398, 600, 626, 772], [330, 1390, 694, 1450]]
    (carpeta / "piernas.json").write_text(json.dumps({
        "delgadas": "nuevas/delgadas.png", "musculosas": "nuevas/musculosas.png",
        "anclas": ancla, "region": REGION, "encima": [CINTA],
    }))
    assert zonas["fijas"]
    return carpeta


def armar(carpeta):
    piernas.armar(carpeta, privado=carpeta.parent.parent)
    return {n: abrir(carpeta / f"crudo/{n}.png") for n in VARIANTES}


def test_fuera_de_la_region_no_cambia_ni_un_pixel(forma):
    antes = datos(limpiar(Image.open(forma / "crudo/delgado.png")))  # como ya llega a la app
    despues = armar(forma)["delgado"]
    assert np.array_equal(antes[:755], despues[:755])
    assert np.array_equal(antes[:, :290], despues[:, :290])
    assert not np.array_equal(antes[900:1300], despues[900:1300])


def test_los_adornos_quedan_encima_de_las_piernas():
    torso = Image.new("RGBA", (1024, 1536), (10, 20, 30, 255))
    nuevas = Image.new("RGBA", (1024, 1536), (200, 100, 50, 255))
    r = datos(vestir(torso, nuevas, REGION, [CINTA]))
    assert tuple(r[850, 580]) == (10, 20, 30, 255)
    assert tuple(r[850, 450]) == (200, 100, 50, 255)
    assert tuple(r[700, 450]) == (10, 20, 30, 255)


def test_donde_las_piernas_nuevas_son_transparentes_no_queda_pantalon():
    torso = Image.new("RGBA", (1024, 1536), (10, 20, 30, 255))
    r = datos(vestir(torso, Image.new("RGBA", (1024, 1536)), REGION, []))
    assert r[1000, 500, 3] == 0


def test_el_desfase_mueve_las_piernas():
    nuevas = Image.new("RGBA", (1024, 1536))
    nuevas.putpixel((500, 1000), (255, 0, 0, 255))
    r = datos(vestir(Image.new("RGBA", (1024, 1536)), nuevas, REGION, [], (3, -2)))
    assert tuple(r[998, 503]) == (255, 0, 0, 255)


def test_el_musculoso_lleva_las_piernas_musculosas_y_los_demas_las_delgadas(forma):
    listas = armar(forma)
    for nombre in VARIANTES:
        rojo, verde = listas[nombre][1100, 500, :2].astype(int)
        assert (verde > rojo) == (nombre == "musculoso"), nombre


def test_repetirlo_da_el_mismo_resultado_y_conserva_el_original(forma):
    original = {n: (forma / f"crudo/{n}.png").read_bytes() for n in VARIANTES}
    uno = armar(forma)
    dos = armar(forma)
    for n in VARIANTES:
        assert np.array_equal(uno[n], dos[n]), n
        assert (forma / f"crudo-pantalon/{n}.png").read_bytes() == original[n], n


def test_la_espalda_no_necesita_ojos(forma):
    (forma / "crudo/ojos.png").unlink()
    piernas.armar(forma, privado=forma.parent.parent)
    assert not (forma / "crudo/ojos.png").exists()


def test_dorar_cambia_solo_el_filo_azul_de_la_zona():
    imagen = Image.new("RGBA", (1024, 1536), (40, 90, 230, 255))
    ImageDraw.Draw(imagen).rectangle((450, 900, 500, 950), fill=(230, 170, 130, 255))
    r = datos(dorar(imagen, [[[400, 800], [600, 800], [600, 1000], [400, 1000]]])).astype(int)
    assert r[820, 420, 0] > r[820, 420, 2] + 80  # azul a dorado
    assert tuple(r[920, 470]) == (230, 170, 130, 255)  # la piel no
    assert tuple(r[700, 420]) == (40, 90, 230, 255)  # fuera de la zona no
