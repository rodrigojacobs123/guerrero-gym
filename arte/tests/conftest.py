import base64
import io
from types import SimpleNamespace

import pytest
from PIL import Image

from arte.gasto import Registro


def png_en_base64():
    memoria = io.BytesIO()
    Image.new("RGBA", (8, 12), (0, 0, 0, 0)).save(memoria, "PNG")
    return base64.b64encode(memoria.getvalue()).decode()


class ClienteFalso:
    """Sustituye a OpenAI: responde con la misma forma, sin red ni costo."""

    def __init__(self):
        self.llamadas = 0
        self.exitosas = 0
        self.fallar_en = None
        self.error = RuntimeError("rechazada")
        self.pedidos = []
        self.images = self

    def generate(self, **parametros):
        self.llamadas += 1
        self.pedidos.append(parametros)
        if self.llamadas == self.fallar_en:
            raise self.error
        self.exitosas += 1
        uso = SimpleNamespace(
            input_tokens=1100,
            output_tokens=664,
            input_tokens_details=SimpleNamespace(text_tokens=100, image_tokens=1000),
        )
        return SimpleNamespace(data=[SimpleNamespace(b64_json=png_en_base64())], usage=uso)

    edit = generate


@pytest.fixture
def cliente_falso():
    return ClienteFalso()


@pytest.fixture
def registro(tmp_path):
    return Registro(tmp_path / "gasto.csv")
