import subprocess

from PIL import Image

from arte.foto import preparar_foto


def test_endereza_y_quita_metadatos(tmp_path):
    imagen = Image.new("RGB", (400, 300), "navy")
    exif = Image.Exif()
    exif[274] = 6  # girada 90 grados
    exif.get_ifd(0x8825)[1] = "N"  # ubicación GPS
    imagen.save(tmp_path / "IMG_1.jpg", exif=exif)

    salida = Image.open(preparar_foto(tmp_path / "IMG_1.jpg", tmp_path / "cara.jpg"))

    assert salida.size == (300, 400)
    assert not salida.getexif()


def test_convierte_heic(tmp_path):
    Image.new("RGB", (320, 480), "teal").save(tmp_path / "a.png")
    heic = tmp_path / "IMG_2.HEIC"
    subprocess.run(
        ["sips", "-s", "format", "heic", tmp_path / "a.png", "--out", heic],
        check=True, capture_output=True,
    )

    salida = Image.open(preparar_foto(heic, tmp_path / "cara.jpg"))

    assert salida.format == "JPEG"
    assert salida.size == (320, 480)


def test_reduce_fotos_enormes(tmp_path):
    Image.new("RGB", (3000, 4000), "gray").save(tmp_path / "grande.jpg")
    salida = Image.open(preparar_foto(tmp_path / "grande.jpg", tmp_path / "cara.jpg"))
    assert salida.size == (1152, 1536)
