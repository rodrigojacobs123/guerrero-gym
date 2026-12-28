from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace

import pytest

from arte.gasto import Registro, TopeExcedido, costo_estimado, costo_real


def test_costo_estimado():
    assert costo_estimado("max", 3, 1) == pytest.approx(3 * (0.16464 + 0.03))


def test_costo_real_usa_los_tokens_cobrados():
    uso = SimpleNamespace(
        output_tokens=5488,
        input_tokens=3200,
        input_tokens_details=SimpleNamespace(text_tokens=200, image_tokens=3000),
    )
    assert costo_real(uso) == pytest.approx(0.16464 + 0.001 + 0.024)


def test_tope_total_detiene_antes_de_pagar(tmp_path):
    r = Registro(tmp_path / "gasto.csv", tope_total=25, tope_fase=100)
    r.anotar("f1", "x", "a.png", "m", "max", 24.90)
    with pytest.raises(TopeExcedido):
        r.autorizar("f1", 0.20)


def test_tope_de_fase(tmp_path):
    r = Registro(tmp_path / "gasto.csv")
    r.anotar("fase0", "x", "a.png", "m", "max", 4.95)
    with pytest.raises(TopeExcedido):
        r.autorizar("fase0", 0.10)
    r.autorizar("fase3", 0.10)


def test_el_gasto_sobrevive_entre_ejecuciones(tmp_path):
    Registro(tmp_path / "gasto.csv").anotar("fase0", "x", "a.png", "m", "low", 0.5)
    otro = Registro(tmp_path / "gasto.csv")
    otro.anotar("fase1", "x", "b.png", "m", "low", 0.25)
    assert otro.total() == pytest.approx(0.75)
    assert otro.total("fase0") == pytest.approx(0.5)


def test_varios_lotes_a_la_vez_no_rebasan_el_tope(tmp_path):
    def comprar(n):
        try:
            Registro(tmp_path / "gasto.csv", tope_fase=1.0).reservar(("fase0", "x", f"{n}.png", "m", "max"), 0.3)
            return 1
        except TopeExcedido:
            return 0

    with ThreadPoolExecutor(12) as hilos:
        assert sum(hilos.map(comprar, range(40))) == 3
    assert Registro(tmp_path / "gasto.csv").total() == pytest.approx(0.9)
