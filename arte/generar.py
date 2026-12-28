"""Pide un lote de imágenes a OpenAI.

    python -m arte.generar --forma 2 borradores        solo informa cantidad y costo
    python -m arte.generar --forma 2 borradores --si   genera y cobra

Lee privado/lotes/forma2.toml y guarda en privado/borradores/forma2/.
"""

import argparse
import base64
import sys
import tomllib
from contextlib import ExitStack
from pathlib import Path

import openai
from dotenv import load_dotenv

from arte.gasto import Registro, TopeExcedido, costo_estimado, costo_real

RAIZ = Path(__file__).resolve().parent.parent
TOPE_POR_FORMA = 3.5  # USD; una forma completa, frente y espalda, cuesta unos 2.42


class LoteIncompleto(Exception):
    """Falló una imagen. Las anteriores ya están guardadas."""


def cargar_lote(nombre: str, forma: int, privado: Path) -> dict:
    lotes = privado / "lotes" / f"forma{forma}.toml"
    if not lotes.exists():
        raise SystemExit(f"Faltan tus instrucciones. Copia arte/lotes/ejemplo.toml a {lotes} y edítalas.")
    datos = tomllib.loads(lotes.read_text(encoding="utf-8"))
    if nombre not in datos["lotes"]:
        raise SystemExit(f"No existe el lote '{nombre}'. Hay: {', '.join(datos['lotes'])}")
    lote = datos["lotes"][nombre]
    comun = datos["comun"].strip() if lote.get("usa_comun") else ""
    imagenes = [
        {"modelo": i["modelo"], "instruccion": f"{comun}\n{i['instruccion'].strip()}".strip()}
        for i in lote["imagenes"]
        for _ in range(i.get("veces", 1))
    ]
    return {
        "nombre": nombre,
        "fase": f"forma{forma}",
        "calidad": lote["calidad"],
        "referencias": [privado / r for r in lote.get("referencias", [])],
        "imagenes": imagenes,
    }


def _pendientes(lote: dict, destino: Path) -> list[tuple[Path, dict]]:
    rutas = [(destino / f"{lote['nombre']}-{n}.png", i) for n, i in enumerate(lote["imagenes"], 1)]
    return [(ruta, imagen) for ruta, imagen in rutas if not ruta.exists()]


def _pedir(cliente, lote: dict, imagen: dict):
    parametros = {
        "model": imagen["modelo"],
        "prompt": imagen["instruccion"],
        "n": 1,
        "size": "1024x1536",
        "quality": lote["calidad"],
        "background": "transparent",
        "output_format": "png",
    }
    if not lote["referencias"]:
        return cliente.images.generate(**parametros)
    with ExitStack() as abiertos:
        archivos = [abiertos.enter_context(open(r, "rb")) for r in lote["referencias"]]
        return cliente.images.edit(image=archivos, **parametros)


def ejecutar_lote(lote: dict, cliente, registro: Registro, destino: Path) -> list[Path]:
    for referencia in lote["referencias"]:
        if not Path(referencia).exists():
            raise FileNotFoundError(f"Falta la imagen de referencia {referencia}")

    destino.mkdir(parents=True, exist_ok=True)
    por_imagen = costo_estimado(lote["calidad"], 1, len(lote["referencias"]))
    pendientes = _pendientes(lote, destino)
    registro.autorizar(lote["fase"], por_imagen * len(pendientes))

    for ruta, imagen in pendientes:
        compra = (lote["fase"], lote["nombre"], ruta.name, imagen["modelo"], lote["calidad"])
        registro.reservar(compra, por_imagen)
        try:
            respuesta = _pedir(cliente, lote, imagen)
        except openai.APIStatusError as error:
            if error.status_code < 500:  # la rechazó sin generarla: no hay cobro
                registro.ajustar(compra, por_imagen, 0)
            raise LoteIncompleto(f"No se pudo generar {ruta.name}: {error}") from error
        except Exception as error:
            raise LoteIncompleto(f"Falló {ruta.name}; quizá se cobró: {error}") from error
        try:
            contenido = base64.b64decode(respuesta.data[0].b64_json)
        except (IndexError, TypeError, ValueError) as error:
            raise LoteIncompleto(f"OpenAI respondió sin imagen en {ruta.name}; quizá se cobró.") from error
        ruta.write_bytes(contenido)
        try:
            registro.ajustar(compra, por_imagen, costo_real(respuesta.usage))
        except (AttributeError, TypeError):
            pass  # sin el detalle del cobro se queda anotada la reserva

    return [destino / f"{lote['nombre']}-{n}.png" for n in range(1, len(lote["imagenes"]) + 1)]


def main(argumentos=None, cliente=None, privado: Path = RAIZ / "privado") -> None:
    lector = argparse.ArgumentParser(description="Genera un lote de arte con OpenAI")
    lector.add_argument("--forma", type=int, choices=range(1, 7), required=True)
    lector.add_argument("lote")
    lector.add_argument("--si", action="store_true", help="confirma el gasto y genera")
    opciones = lector.parse_args(argumentos)

    lote = cargar_lote(opciones.lote, opciones.forma, privado)
    destino = privado / "borradores" / f"forma{opciones.forma}"
    registro = Registro(privado / "gasto.csv", tope_fase=TOPE_POR_FORMA)
    faltan = len(_pendientes(lote, destino))
    estimado = costo_estimado(lote["calidad"], faltan, len(lote["referencias"]))
    print(f"Forma {opciones.forma}, lote {lote['nombre']}: {faltan} imágenes, calidad {lote['calidad']}, unos {estimado:.2f} USD.")
    print(f"Gastado hasta hoy: {registro.total():.2f} USD de {registro.tope_total:.0f}.")
    if not opciones.si:
        print("No se generó nada. Agrega --si para confirmar.")
        return

    if cliente is None:
        load_dotenv(RAIZ / ".env")
        try:
            cliente = openai.OpenAI(max_retries=0, timeout=600)
        except openai.OpenAIError:
            sys.exit("Falta la llave. Escríbela en el archivo .env, en la línea OPENAI_API_KEY=")
    try:
        rutas = ejecutar_lote(lote, cliente, registro, destino)
    except KeyboardInterrupt:
        sys.exit(f"\nInterrumpido; la última imagen quizá se cobró.\nGastado hasta hoy: {registro.total():.2f} USD.")
    except (LoteIncompleto, TopeExcedido, FileNotFoundError) as error:
        sys.exit(f"{error}\nGastado hasta hoy: {registro.total():.2f} USD.")
    print("Listo:\n" + "\n".join(f"  {r}" for r in rutas))
    print(f"Gastado hasta hoy: {registro.total():.2f} USD.")


if __name__ == "__main__":
    main()
