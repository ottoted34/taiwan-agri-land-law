from pathlib import Path
from xml.etree import ElementTree
from zipfile import ZipFile

import pytest


FORMS = Path(__file__).resolve().parents[1] / "web" / "public" / "forms"


@pytest.mark.parametrize("name,fields", [
    ("shared-agreement", ["全體共有人簽署", "分管區域圖", "分管面積", "違規位置及面積"]),
    ("shared-declaration", ["地籍圖", "本人違規使用面積未大於本人就該筆土地之應有部分面積", "違規使用共有人"]),
])
def test_shared_form_downloads(name, fields):
    with ZipFile(FORMS / f"{name}.docx") as doc:
        text = "".join(ElementTree.fromstring(doc.read("word/document.xml")).itertext())
        assert "非官方參考範本" in text
        for field in fields:
            assert field in text
    assert (FORMS / f"{name}.pdf").read_bytes().startswith(b"%PDF-")
