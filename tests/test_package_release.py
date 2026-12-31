import pytest

import package_release as release


def test_license_text_falls_back_to_readme(tmp_path):
    (tmp_path / "Readme.md").write_text("# lib\n\n## Usage\nx\n\n## License\n\nThe MIT License (MIT)\n\nCopyright (c) 2019 A\n\n## Other\ny\n")
    text = release.license_text(tmp_path)
    assert "Copyright (c) 2019 A" in text and "Usage" not in text and "Other" not in text
    (tmp_path / "LICENSE").write_text("full")
    assert release.license_text(tmp_path) == "full"


def test_missing_license_names_the_package(tmp_path):
    (tmp_path / "README.md").write_text("## License\nMIT\n")
    with pytest.raises(ValueError, match=tmp_path.name):
        release.license_text(tmp_path)
