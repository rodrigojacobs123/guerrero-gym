"""Precios de OpenAI, registro de lo gastado y topes que detienen el script.

Precios de la documentación oficial, revisados el 27 de diciembre de 2026.
"""

import csv
import fcntl
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path

SALIDA_POR_IMAGEN = {  # USD por imagen vertical de 1024x1536
    "low": 0.01992,
    "medium": 0.03396,
    "high": 0.04116,
    "xhigh": 0.07377,
    "max": 0.16464,
}
USD_TOKEN_TEXTO = 5 / 1e6
USD_TOKEN_IMAGEN = 8 / 1e6
USD_TOKEN_SALIDA = 30 / 1e6
RESERVA_POR_REFERENCIA = 0.03  # estimación propia; el registro usa el cobro real

COLUMNAS = ["fecha", "fase", "lote", "archivo", "modelo", "calidad", "usd"]


class TopeExcedido(Exception):
    """El gasto pasaría de un límite acordado."""


def costo_estimado(calidad: str, cantidad: int, referencias: int) -> float:
    return cantidad * (SALIDA_POR_IMAGEN[calidad] + referencias * RESERVA_POR_REFERENCIA)


def costo_real(uso) -> float:
    detalle = getattr(uso, "input_tokens_details", None)
    texto = detalle.text_tokens if detalle else 0
    imagen = detalle.image_tokens if detalle else uso.input_tokens
    return (
        texto * USD_TOKEN_TEXTO
        + imagen * USD_TOKEN_IMAGEN
        + uso.output_tokens * USD_TOKEN_SALIDA
    )


class Registro:
    """Lista de compras en un CSV local. Es la única fuente para saber cuánto se ha gastado."""

    def __init__(self, ruta: Path, tope_total: float = 25.0, tope_fase: float = 5.0):
        self.ruta = Path(ruta)
        self.tope_total = tope_total
        self.tope_fase = tope_fase

    def total(self, fase: str | None = None) -> float:
        if not self.ruta.exists():
            return 0.0
        with self.ruta.open(newline="", encoding="utf-8") as archivo:
            return sum(
                float(fila["usd"])
                for fila in csv.DictReader(archivo)
                if fase is None or fila["fase"] == fase
            )

    def autorizar(self, fase: str, estimado: float) -> None:
        limites = (
            ("total", self.total(), self.tope_total),
            (f"de {fase}", self.total(fase), self.tope_fase),
        )
        for nombre, gastado, tope in limites:
            if gastado + estimado > tope:
                raise TopeExcedido(
                    f"Tope {nombre}: llevas {gastado:.2f} USD y esto sumaría "
                    f"{estimado:.2f}. El límite es {tope:.2f} USD."
                )

    @contextmanager
    def _candado(self):
        """Un solo proceso a la vez consulta y anota, aunque corran varios lotes."""
        self.ruta.parent.mkdir(parents=True, exist_ok=True)
        with self.ruta.with_suffix(".lock").open("w") as candado:
            fcntl.flock(candado, fcntl.LOCK_EX)
            yield

    def reservar(self, compra: tuple, usd: float) -> None:
        """Anota el gasto antes de pedir la imagen: si algo se interrumpe, ya quedó contado."""
        with self._candado():
            self.autorizar(compra[0], usd)
            self.anotar(*compra, usd)

    def ajustar(self, compra: tuple, reservado: float, cobrado: float) -> None:
        """Corrige la reserva con lo que de verdad se cobró, en un renglón aparte."""
        fase, lote, archivo, modelo, calidad = compra
        with self._candado():
            self.anotar(fase, lote, f"{archivo} (ajuste)", modelo, calidad, cobrado - reservado)

    def anotar(self, fase, lote, archivo, modelo, calidad, usd) -> None:
        nuevo = not self.ruta.exists()
        self.ruta.parent.mkdir(parents=True, exist_ok=True)
        with self.ruta.open("a", newline="", encoding="utf-8") as salida:
            escritor = csv.writer(salida)
            if nuevo:
                escritor.writerow(COLUMNAS)
            fecha = datetime.now().isoformat(timespec="seconds")
            escritor.writerow([fecha, fase, lote, archivo, modelo, calidad, f"{usd:.6f}"])
