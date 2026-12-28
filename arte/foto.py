"""Deja la foto lista para usarla de referencia: derecha, en JPEG y sin ubicación.

    python -m arte.foto      toma la foto que haya en privado/foto/ y crea lista/cara.jpg
    python -m arte.foto 352 596 628 892      igual, pero solo con ese recuadro (izquierda arriba derecha abajo)
"""

import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageOps

CARPETA = Path(__file__).resolve().parent.parent / "privado" / "foto"
FORMATOS = {".jpg", ".jpeg", ".png", ".heic", ".heif", ".webp"}


def preparar_foto(
    origen: Path,
    destino: Path,
    lado_max: int = 1536,
    recorte: tuple[int, int, int, int] | None = None,
) -> Path:
    with tempfile.TemporaryDirectory() as temporal:
        if origen.suffix.lower() in {".heic", ".heif"}:
            convertida = Path(temporal) / "foto.jpg"
            subprocess.run(
                ["sips", "-s", "format", "jpeg", str(origen), "--out", str(convertida)],
                check=True, capture_output=True,
            )
            origen = convertida
        with Image.open(origen) as abierta:
            derecha = ImageOps.exif_transpose(abierta).convert("RGB")
    if recorte:
        # Solo la cara: el fondo no debe salir de esta computadora.
        derecha = derecha.crop(recorte)
        escala = 1024 / max(derecha.size)
        derecha = derecha.resize([round(v * escala) for v in derecha.size], Image.Resampling.LANCZOS)
    derecha.thumbnail((lado_max, lado_max), Image.Resampling.LANCZOS)
    # Se copian solo los píxeles, para no arrastrar fecha, cámara ni GPS.
    limpia = Image.new("RGB", derecha.size)
    limpia.paste(derecha)
    limpia.save(destino, "JPEG", quality=95)
    return destino


def main() -> None:
    CARPETA.mkdir(parents=True, exist_ok=True)
    fotos = [f for f in CARPETA.iterdir() if f.suffix.lower() in FORMATOS]
    if len(fotos) != 1:
        sys.exit(f"Deja una sola foto en {CARPETA}. Ahora hay {len(fotos)}.")
    medidas = tuple(int(v) for v in sys.argv[1:])
    if len(medidas) not in (0, 4):
        sys.exit("El recorte lleva 4 números: izquierda arriba derecha abajo.")
    # En su propia carpeta, para no escribir nunca sobre la foto original.
    destino = CARPETA / "lista" / "cara.jpg"
    destino.parent.mkdir(exist_ok=True)
    print(f"Lista: {preparar_foto(fotos[0], destino, recorte=medidas or None)}")


if __name__ == "__main__":
    main()
