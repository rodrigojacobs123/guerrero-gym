from PIL import Image

from arte.foto import preparar_foto


def test_el_recorte_deja_fuera_el_fondo_y_agranda_la_cara(tmp_path):
    foto = Image.new("RGB", (400, 600), "red")
    foto.paste("blue", (100, 200, 200, 300))
    foto.save(tmp_path / "foto.png")
    destino = preparar_foto(tmp_path / "foto.png", tmp_path / "cara.jpg", recorte=(100, 200, 200, 300))
    with Image.open(destino) as cara:
        assert cara.size == (1024, 1024)
        for punto in [(5, 5), (1018, 1018), (512, 512)]:
            rojo, _, azul = cara.getpixel(punto)
            assert azul > 200 and rojo < 50
