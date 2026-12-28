import numpy as np
from PIL import Image, ImageDraw

from arte.componer import limpiar


def test_quita_manchas_del_fondo_y_conserva_la_figura():
    sucia = Image.new("RGBA", (400, 600), (0, 0, 0, 0))
    dibujo = ImageDraw.Draw(sucia)
    dibujo.rectangle((0, 0, 60, 60), fill=(5, 5, 5, 255))  # mancha sólida en la esquina
    dibujo.rectangle((300, 200, 399, 500), fill=(5, 5, 5, 60))  # neblina
    dibujo.rectangle((120, 100, 280, 550), fill=(200, 150, 120, 255))  # figura
    dibujo.line((120, 100, 120, 550), fill=(200, 150, 120, 128))  # orilla suave
    limpia = np.asarray(limpiar(sucia))
    assert limpia[30, 30, 3] == 0
    assert limpia[350, 350, 3] == 0
    assert limpia[300, 200, 3] == 255
    assert limpia[300, 120, 3] == 128
