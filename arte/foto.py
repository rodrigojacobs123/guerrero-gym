"""Deja la foto lista para usarla de referencia: derecha, en JPEG y sin ubicación.

    python -m arte.foto      toma la foto que haya en privado/foto/ y crea cara.jpg
"""

import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageOps

CARPETA = Path(__file__).resolve().parent.parent / "privado" / "foto"
FORMATOS = {".jpg", ".jpeg", ".png", ".heic", ".heif", ".webp"}


def preparar_foto(origen: Path, destino: Path, lado_max: int = 1536) -> Path:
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
    derecha.thumbnail((lado_max, lado_max), Image.Resampling.LANCZOS)
    # Se copian solo los píxeles, para no arrastrar fecha, cámara ni GPS.
    limpia = Image.new("RGB", derecha.size)
    limpia.paste(derecha)
    limpia.save(destino, "JPEG", quality=95)
    return destino


def main() -> None:
    CARPETA.mkdir(parents=True, exist_ok=True)
    fotos = [f for f in CARPETA.iterdir() if f.suffix.lower() in FORMATOS and f.name != "cara.jpg"]
    if len(fotos) != 1:
        sys.exit(f"Deja una sola foto en {CARPETA}. Ahora hay {len(fotos)}.")
    print(f"Lista: {preparar_foto(fotos[0], CARPETA / 'cara.jpg')}")


if __name__ == "__main__":
    main()
