import json

import pytest
from PIL import Image, ImageDraw

from arte import marcar
from arte.marcar import pares_de_contorno


def rectangulo(x0, x1):
    imagen = Image.new("RGBA", (400, 600), (0, 0, 0, 0))
    ImageDraw.Draw(imagen).rectangle((x0, 100, x1, 500), fill=(200, 150, 120, 255))
    return imagen


def test_reparte_puntos_en_el_mismo_avance_de_los_dos_contornos():
    tramo = [[[150, 100], [100, 100]], [[150, 500], [100, 500]]]
    pares = pares_de_contorno(rectangulo(150, 250), rectangulo(100, 300), [tramo], paso=100)
    assert len(pares) >= 5
    for par in pares:
        # El borde izquierdo pasa de x=150 a x=100 a la misma altura.
        assert par["de"][0] * 400 == pytest.approx(150, abs=1)
        assert par["a"][0] * 400 == pytest.approx(100, abs=1)
        assert par["a"][1] == pytest.approx(par["de"][1], abs=0.005)


def test_avisa_si_una_marca_queda_lejos_del_contorno():
    tramo = [[[200, 300], [100, 100]], [[150, 500], [100, 500]]]
    with pytest.raises(ValueError, match="lejos del contorno"):
        pares_de_contorno(rectangulo(150, 250), rectangulo(100, 300), [tramo])


def test_una_marca_mal_puesta_se_explica_sin_error_tecnico(tmp_path, monkeypatch):
    (tmp_path / "crudo").mkdir()
    for nombre in ("delgado", "musculoso"):
        rectangulo(150, 250).resize((1024, 1536)).save(tmp_path / "crudo" / f"{nombre}.png")
    marcas = {"fijas": [[0, 0, 1024, 1536]], "contornos": [[[[600, 700], [384, 700]], [[384, 900], [384, 900]]]]}
    (tmp_path / "marcas.json").write_text(json.dumps(marcas))
    monkeypatch.setattr("sys.argv", ["marcar", str(tmp_path)])
    with pytest.raises(SystemExit, match=r"600, 700.*lejos del contorno"):
        marcar.main()
