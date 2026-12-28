"""Convierte las ilustraciones aprobadas en las capas que anima la app.

    python -m arte.componer privado/arte/forma1

Lee crudo/{delgado,musculoso,ojos,sin_pelo}.png y zonas.json; escribe final/ en webp.
La vista de espalda no tiene ojos: basta con que su zonas.json no los marque.
"""

import json
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

TAMANO = (1024, 1536)
PARECIDO_MINIMO = 0.85
CONTORNO_DISTINTO_MAXIMO = 0.03
BORDE_SUAVE = 8
# Aire alrededor de la ilustración para que el aura no se corte. Igual que MARGEN en src/guerrero/malla.ts.
MARGEN = 0.12


class ErrorAlineacion(Exception):
    """La variante no conserva la pose; no se puede usar."""


def _gris(imagen: Image.Image) -> np.ndarray:
    fondo = Image.new("RGBA", imagen.size, (128, 128, 128, 255))
    return np.asarray(Image.alpha_composite(fondo, imagen).convert("L"), dtype=np.float32) / 255


def _mascara_cajas(tamano, cajas) -> np.ndarray:
    ancho, alto = tamano
    mascara = np.zeros((alto, ancho), np.uint8)
    for x0, y0, x1, y1 in cajas:
        mascara[int(y0 * alto) : int(y1 * alto), int(x0 * ancho) : int(x1 * ancho)] = 255
    return mascara


def limpiar(imagen: Image.Image) -> Image.Image:
    """Quita manchas sueltas del fondo: solo queda la figura con su orilla suave."""
    datos = np.asarray(imagen.convert("RGBA")).copy()
    solido = (datos[..., 3] > 200).astype(np.uint8)
    _, etiquetas, medidas, _ = cv2.connectedComponentsWithStats(solido, connectivity=8)
    if len(medidas) < 2:
        return imagen
    mayor = 1 + int(medidas[1:, cv2.CC_STAT_AREA].argmax())
    figura = (etiquetas == mayor).astype(np.uint8)
    cerca = cv2.dilate(figura, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)))
    datos[..., 3] *= cerca
    return Image.fromarray(datos, "RGBA")


def alinear(base: Image.Image, variante: Image.Image, cajas_fijas) -> tuple[Image.Image, float]:
    """Mueve la variante para que coincida con la base, midiendo solo lo que no debía cambiar."""
    if variante.size != base.size:
        variante = variante.resize(base.size, Image.Resampling.LANCZOS)
    a, b = _gris(base), _gris(variante)
    mascara = _mascara_cajas(base.size, cajas_fijas)
    matriz = np.eye(2, 3, dtype=np.float32)
    criterio = (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 120, 1e-6)
    parecido = 0.0
    try:
        for escala in (0.125, 0.25, 0.5, 1.0):
            chica = lambda m: cv2.resize(m, None, fx=escala, fy=escala, interpolation=cv2.INTER_AREA)
            m = matriz.copy()
            m[:, 2] *= escala
            parecido, m = cv2.findTransformECC(
                chica(a), chica(b), m, cv2.MOTION_AFFINE, criterio, chica(mascara), 5
            )
            m[:, 2] /= escala
            matriz = m
    except cv2.error as error:
        raise ErrorAlineacion("La variante cambió de pose y no se pudo alinear.") from error

    deformacion = np.abs(matriz[:, :2] - np.eye(2)).max()
    if parecido < PARECIDO_MINIMO or deformacion > 0.15:
        raise ErrorAlineacion(f"La variante no coincide con la original (parecido {parecido:.2f}).")

    # Se mueve con el color ya multiplicado por su transparencia, para no crear orillas oscuras.
    datos = np.asarray(variante, dtype=np.float32) / 255
    datos = np.dstack([datos[..., :3] * datos[..., 3:], datos[..., 3]])
    movida = cv2.warpAffine(
        datos, matriz, base.size, flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP
    ).clip(0, 1)
    alfa = movida[..., 3:]
    color = np.divide(movida[..., :3], alfa, out=np.zeros_like(movida[..., :3]), where=alfa > 1e-4)
    final = np.dstack([color.clip(0, 1), alfa[..., 0]])
    return Image.fromarray((final * 255).round().astype(np.uint8), "RGBA"), float(parecido)


def _mascara_poligono(poligono, tamano=TAMANO, borde=BORDE_SUAVE) -> np.ndarray:
    ancho, alto = tamano
    dibujo = Image.new("L", tamano, 0)
    ImageDraw.Draw(dibujo).polygon([(x * ancho, y * alto) for x, y in poligono], fill=255)
    return np.asarray(dibujo.filter(ImageFilter.GaussianBlur(borde / 2)), dtype=np.float32) / 255


def _con_alfa(imagen: np.ndarray, alfa: np.ndarray) -> Image.Image:
    salida = imagen.copy()
    salida[..., 3] = imagen[..., 3] * alfa
    return Image.fromarray(salida.round().clip(0, 255).astype(np.uint8), "RGBA")


def _mezclar(a: np.ndarray, b: np.ndarray, peso: np.ndarray) -> Image.Image:
    """a donde peso es 0, b donde peso es 1, respetando la transparencia de ambas."""
    peso = peso[..., None]
    alfa = a[..., 3:] * (1 - peso) + b[..., 3:] * peso
    color = a[..., :3] * a[..., 3:] * (1 - peso) + b[..., :3] * b[..., 3:] * peso
    color = np.divide(color, alfa, out=np.zeros_like(color), where=alfa > 0)
    return Image.fromarray(np.dstack([color, alfa]).round().clip(0, 255).astype(np.uint8), "RGBA")


def _capa_pelo(base: np.ndarray, sin_pelo: np.ndarray, poligono) -> np.ndarray:
    """Es pelo lo que cambia entre las dos versiones, dentro de la zona marcada."""
    visible_a = base[..., :3] * base[..., 3:] / 255
    visible_b = sin_pelo[..., :3] * sin_pelo[..., 3:] / 255
    cambio = np.maximum(
        np.abs(visible_a - visible_b).max(axis=2), np.abs(base[..., 3] - sin_pelo[..., 3])
    )
    cambio = cv2.GaussianBlur(cambio, (0, 0), 1.2)
    return ((cambio - 10) / 20).clip(0, 1) * _mascara_poligono(poligono)


def _silueta(cuerpo: Image.Image) -> Image.Image:
    """Distancia aproximada al cuerpo en tres alcances: cerca (R), media (G) y lejos (B)."""
    ancho, alto = cuerpo.size
    aire = (round(ancho * MARGEN), round(alto * MARGEN))
    amplia = Image.new("L", (ancho + 2 * aire[0], alto + 2 * aire[1]), 0)
    amplia.paste(cuerpo.getchannel("A"), aire)
    borrosa = Image.merge("RGB", [amplia.filter(ImageFilter.GaussianBlur(r)) for r in (10, 36, 90)])
    # Es una mancha suave: a la mitad del tamaño se ve igual y pesa la cuarta parte.
    return borrosa.resize((amplia.width // 2, amplia.height // 2), Image.Resampling.BILINEAR)


def calcular_campo(zonas: dict, cols: int = 64, filas: int = 96) -> dict:
    """Lleva cada punto del cuerpo delgado a su pareja en el musculoso.

    Interpolación thin-plate spline: respeta exactamente los pares marcados y las zonas fijas.
    """
    orillas = [(x, y) for x in (0, 0.5, 1) for y in (0, 0.5, 1) if (x, y) != (0.5, 0.5)]
    fijos = orillas + [
        (x0 + (x1 - x0) * i / 3, y0 + (y1 - y0) * j / 3)
        for x0, y0, x1, y1 in zonas["fijas"] for i in range(4) for j in range(4)
    ]
    origen = np.array([p["de"] for p in zonas["pares"]] + fijos, float)
    destino = np.array([p["a"] for p in zonas["pares"]] + fijos, float)

    proporcion = np.array([TAMANO[0] / TAMANO[1], 1.0])
    puntos = origen * proporcion

    def nucleo(a, b):
        r2 = ((a[:, None] - b[None]) ** 2).sum(axis=2)
        return 0.5 * r2 * np.log(np.maximum(r2, 1e-12))

    n = len(puntos)
    lineal = np.column_stack([np.ones(n), puntos])
    sistema = np.block([
        [nucleo(puntos, puntos) + 1e-7 * np.eye(n), lineal],
        [lineal.T, np.zeros((3, 3))],
    ])
    pesos = np.linalg.lstsq(sistema, np.vstack([destino - origen, np.zeros((3, 2))]), rcond=None)[0]

    xs, ys = np.meshgrid(np.linspace(0, 1, cols + 1), np.linspace(0, 1, filas + 1))
    rejilla = np.column_stack([xs.ravel(), ys.ravel()]) * proporcion
    campo = nucleo(rejilla, puntos) @ pesos[:n]
    campo += np.column_stack([np.ones(len(rejilla)), rejilla]) @ pesos[n:]
    return {"cols": cols, "filas": filas, "datos": [round(float(v), 5) for v in campo.ravel()]}


def contorno_distinto(base: Image.Image, musculoso: Image.Image, campo: dict, pares) -> float:
    """Lleva la musculosa a la forma delgada y mide qué parte de la figura no coincide."""
    ancho, alto = base.size
    datos = np.array(campo["datos"], np.float32).reshape(campo["filas"] + 1, campo["cols"] + 1, 2)
    xs, ys = np.meshgrid(np.arange(ancho, dtype=np.float32), np.arange(alto, dtype=np.float32))
    lugar = (xs / (ancho - 1) * campo["cols"], ys / (alto - 1) * campo["filas"])
    corrido = cv2.remap(datos, *lugar, cv2.INTER_LINEAR)
    fuerte = np.asarray(musculoso.getchannel("A"), np.float32)
    traida = cv2.remap(fuerte, xs + corrido[..., 0] * ancho, ys + corrido[..., 1] * alto, cv2.INTER_LINEAR)
    delgada = np.asarray(base.getchannel("A"), np.float32)
    alturas = [p["de"][1] * alto for p in pares]
    tramo = slice(int(min(alturas)), int(max(alturas)))
    return float((np.abs(traida - delgada)[tramo] > 128).sum() / (delgada[tramo] > 128).sum())


def guardar(capa: Image.Image, ruta: Path) -> Path:
    """Pesa la décima parte que en png. La transparencia y la silueta, que guarda distancias, van exactas."""
    if capa.mode == "RGB":
        capa.save(ruta, "WEBP", lossless=True, method=4)
    else:
        capa.save(ruta, "WEBP", quality=92, alpha_quality=100, method=4)
    return ruta


def componer(carpeta: Path, zonas: dict) -> list[Path]:
    con_ojos = "ojos" in zonas
    crudas = {}
    for nombre in ("delgado", "musculoso", *(["ojos"] if con_ojos else []), "sin_pelo"):
        ruta = carpeta / "crudo" / f"{nombre}.png"
        if not ruta.exists():
            raise FileNotFoundError(f"Falta {ruta}")
        with Image.open(ruta) as abierta:
            crudas[nombre] = limpiar(abierta)
        alfa = np.asarray(crudas[nombre].convert("RGBA"))[..., 3]
        if alfa[[0, 0, -1, -1], [0, -1, 0, -1]].any():
            raise ErrorAlineacion(f"{nombre}.png no tiene el fondo transparente.")

    base = crudas["delgado"].resize(TAMANO, Image.Resampling.LANCZOS)
    cajas = zonas["fijas"]
    musculoso, _ = alinear(base, crudas["musculoso"], cajas)
    # Sin pelo la cabeza sí cambia: se alinea con las demás zonas fijas.
    sin_pelo, _ = alinear(base, crudas["sin_pelo"], cajas[1:])

    campo = calcular_campo(zonas)
    distinto = contorno_distinto(base, musculoso, campo, zonas["pares"])
    if distinto > CONTORNO_DISTINTO_MAXIMO:
        raise ErrorAlineacion(
            f"El contorno de la versión musculosa no coincide ({distinto:.1%} distinto). "
            "Cambió de pose o faltan marcas."
        )

    a, s = (np.asarray(i, dtype=np.float32) for i in (base, sin_pelo))
    pelo = _capa_pelo(a, s, zonas["pelo"])
    capas = {
        "delgado": _mezclar(a, s, _mascara_poligono(zonas["pelo"])),
        "musculoso": musculoso,
        "pelo": _con_alfa(a, pelo),
        "silueta": _silueta(base),
    }
    if con_ojos:
        ojos, _ = alinear(base, crudas["ojos"], cajas)
        capas["ojos"] = _con_alfa(np.asarray(ojos, dtype=np.float32), _mascara_poligono(zonas["ojos"]))

    final = carpeta / "final"
    final.mkdir(parents=True, exist_ok=True)
    rutas = [guardar(capa, final / f"{nombre}.webp") for nombre, capa in capas.items()]
    para_la_app = {
        "cabeza": zonas["cabeza"],
        "zonas": zonas["zonas"],
        "bloqueadas": zonas.get("bloqueadas", []),
        "campo": campo,
    }
    (final / "zonas.json").write_text(json.dumps(para_la_app), encoding="utf-8")
    return rutas


def main() -> None:
    carpeta = Path(sys.argv[1])
    zonas = json.loads((carpeta / "zonas.json").read_text(encoding="utf-8"))
    try:
        rutas = componer(carpeta, zonas)
    except (ErrorAlineacion, FileNotFoundError) as error:
        sys.exit(str(error))
    print("Capas listas:\n" + "\n".join(f"  {r}" for r in rutas))


if __name__ == "__main__":
    main()
