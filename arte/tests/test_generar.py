import shutil
from types import SimpleNamespace

import httpx2
import openai
import pytest

from arte.gasto import Registro
from arte.generar import RAIZ, LoteIncompleto, cargar_lote, ejecutar_lote, main

LOTE_DE_3 = {
    "nombre": "prueba",
    "fase": "fase0",
    "calidad": "low",
    "referencias": [],
    "imagenes": [{"modelo": "gpt-image-2.6-flare", "instruccion": "un guerrero"}] * 3,
}


@pytest.fixture
def privado(tmp_path):
    (tmp_path / "lotes").mkdir()
    shutil.copy(RAIZ / "arte" / "lotes" / "ejemplo.toml", tmp_path / "lotes" / "forma1.toml")
    return tmp_path


def test_sin_instrucciones_privadas_dice_como_crearlas(tmp_path):
    with pytest.raises(SystemExit, match="ejemplo.toml"):
        cargar_lote("borradores", 1, tmp_path)


def test_sin_si_no_llama_a_la_api(cliente_falso, privado, capsys):
    main(["--forma", "1", "borradores"], cliente=cliente_falso, privado=privado)
    assert cliente_falso.llamadas == 0
    salida = capsys.readouterr().out
    assert "6 imágenes" in salida
    assert "0.30 USD" in salida


def test_pide_vertical_transparente_y_guarda(tmp_path, cliente_falso, registro):
    rutas = ejecutar_lote(LOTE_DE_3, cliente_falso, registro, tmp_path)
    assert [r.name for r in rutas] == ["prueba-1.png", "prueba-2.png", "prueba-3.png"]
    pedido = cliente_falso.pedidos[0]
    assert (pedido["size"], pedido["background"], pedido["quality"]) == ("1024x1536", "transparent", "low")
    assert registro.total() == pytest.approx(3 * (664 * 30 + 1000 * 8 + 100 * 5) / 1e6)


def test_fallo_a_mitad_conserva_y_no_recompra(tmp_path, cliente_falso, registro):
    cliente_falso.fallar_en = 2
    with pytest.raises(LoteIncompleto):
        ejecutar_lote(LOTE_DE_3, cliente_falso, registro, tmp_path)
    assert len(list(tmp_path.glob("*.png"))) == 1
    cliente_falso.fallar_en = None
    ejecutar_lote(LOTE_DE_3, cliente_falso, registro, tmp_path)
    assert cliente_falso.exitosas == 3


def test_corte_de_red_se_anota_como_posible_cobro(tmp_path, cliente_falso, registro):
    cliente_falso.fallar_en = 1
    cliente_falso.error = openai.APITimeoutError(httpx2.Request("POST", "https://ejemplo.test"))
    with pytest.raises(LoteIncompleto):
        ejecutar_lote(LOTE_DE_3, cliente_falso, registro, tmp_path)
    assert registro.total() == pytest.approx(0.01992)


def test_falta_una_referencia_y_no_paga(tmp_path, cliente_falso, registro):
    lote = {**LOTE_DE_3, "referencias": [tmp_path / "cara.jpg"]}
    with pytest.raises(FileNotFoundError):
        ejecutar_lote(lote, cliente_falso, registro, tmp_path)
    assert cliente_falso.llamadas == 0


def test_la_llave_nunca_se_imprime(capsys, monkeypatch, cliente_falso, privado):
    monkeypatch.setenv("OPENAI_API_KEY", "sk-secreta")
    main(["--forma", "1", "borradores"], cliente=cliente_falso, privado=privado)
    captura = capsys.readouterr()
    assert "sk-secreta" not in captura.out + captura.err


@pytest.mark.parametrize(
    "nombre, cantidad, modelos",
    [
        ("borradores", 6, {"gpt-image-2.6-flare"}),
        ("final", 3, {"gpt-image-2.6-sunburst"}),
    ],
)
def test_lotes_del_ejemplo(nombre, cantidad, modelos, privado):
    lote = cargar_lote(nombre, 1, privado)
    assert len(lote["imagenes"]) == cantidad
    assert {i["modelo"] for i in lote["imagenes"]} == modelos


def respuesta_http(codigo):
    return httpx2.Response(codigo, request=httpx2.Request("POST", "https://ejemplo.test"))


def test_interrumpir_deja_anotado_el_posible_cobro(tmp_path, cliente_falso, registro):
    cliente_falso.fallar_en = 1
    cliente_falso.error = KeyboardInterrupt()
    with pytest.raises(KeyboardInterrupt):
        ejecutar_lote(LOTE_DE_3, cliente_falso, registro, tmp_path)
    assert registro.total() == pytest.approx(0.01992)


@pytest.mark.parametrize("datos", [[], [SimpleNamespace(b64_json=None)]])
def test_respuesta_sin_imagen_se_anota_y_avisa(datos, tmp_path, cliente_falso, registro):
    cliente_falso.images = SimpleNamespace(generate=lambda **_: SimpleNamespace(data=datos, usage=None))
    with pytest.raises(LoteIncompleto, match="sin imagen"):
        ejecutar_lote(LOTE_DE_3, cliente_falso, registro, tmp_path)
    assert registro.total() == pytest.approx(0.01992)


def test_uso_incompleto_conserva_la_reserva(tmp_path, cliente_falso, registro):
    completa = cliente_falso.generate

    def sin_uso(**parametros):
        respuesta = completa(**parametros)
        respuesta.usage.output_tokens = None
        return respuesta

    cliente_falso.images = SimpleNamespace(generate=sin_uso)
    ejecutar_lote(LOTE_DE_3, cliente_falso, registro, tmp_path)
    assert registro.total() == pytest.approx(3 * 0.01992)


@pytest.mark.parametrize("codigo, gasto", [(400, 0), (429, 0), (500, 0.01992)])
def test_un_rechazo_claro_no_cuenta_como_gasto(codigo, gasto, tmp_path, cliente_falso, registro):
    cliente_falso.fallar_en = 1
    cliente_falso.error = openai.APIStatusError("no", response=respuesta_http(codigo), body=None)
    with pytest.raises(LoteIncompleto):
        ejecutar_lote(LOTE_DE_3, cliente_falso, registro, tmp_path)
    assert registro.total() == pytest.approx(gasto)


def test_cada_forma_usa_sus_instrucciones_y_su_carpeta(cliente_falso, privado):
    ejemplo = (privado / "lotes/forma1.toml").read_text()
    (privado / "lotes/forma2.toml").write_text(ejemplo.replace("flat two-tone", "electric"))
    (privado / "foto/lista").mkdir(parents=True)
    (privado / "foto/lista/cara.jpg").write_bytes(b"inventada")
    main(["--forma", "2", "borradores", "--si"], cliente=cliente_falso, privado=privado)
    assert "electric" in cliente_falso.pedidos[0]["prompt"]
    assert len(list((privado / "borradores/forma2").glob("borradores-*.png"))) == 6
    assert not (privado / "borradores/forma1").exists()
    # El tope por forma sigue a --forma, no a lo que diga un archivo copiado.
    registro = Registro(privado / "gasto.csv")
    assert registro.total("forma2") > 0 and registro.total("forma1") == 0


def test_el_tope_por_forma_detiene_el_lote(cliente_falso, privado):
    (privado / "foto/lista").mkdir(parents=True)
    (privado / "foto/lista/cara.jpg").write_bytes(b"inventada")
    Registro(privado / "gasto.csv").anotar("forma1", "x", "a.png", "m", "max", 3.40)
    with pytest.raises(SystemExit, match="límite es 3.50"):
        main(["--forma", "1", "borradores", "--si"], cliente=cliente_falso, privado=privado)
    assert cliente_falso.llamadas == 0
