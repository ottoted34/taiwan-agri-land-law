"""Package only public build output. Run after the data build and Vite."""
from hashlib import sha256
import json
from pathlib import Path
import re
import sys
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "web/dist"


def license_text(package):
    """Prefer the licence file. Some packages only carry the full text in the readme."""
    for path in sorted(package.glob("LICENSE*")):
        return path.read_text()
    for path in package.iterdir():
        if path.name.lower() == "readme.md":
            section = re.search(r"^#+ *Licen[sc]e *\n(.*?)(?=^#|\Z)", path.read_text(), re.S | re.M | re.I)
            if section and "copyright" in section[1].lower():
                return section[1].strip()
    raise ValueError(f"No licence text for {package.name}")


def licenses():
    modules = ROOT / "web/node_modules"
    lock = json.loads((ROOT / "web/package-lock.json").read_text())
    notices = [(ROOT / "LICENSE").read_text()]
    for name, record in lock["packages"].items():
        if not name or record.get("dev") or record.get("optional"):
            continue
        package = modules.parent / name
        notices.extend([package.name + " " + record["version"], license_text(package)])
    return "\n\n".join(notices)


def package(out):
    out.mkdir(parents=True, exist_ok=True)
    data = {}
    for path in sorted((DIST / "data").rglob("*.json")):
        key = path.relative_to(DIST / "data").as_posix()
        if not re.fullmatch(r"(?:manifest|sources|annexes|faq|recent|list-interps|search-(?:interps|laws|tech)|api/v1/(?:index|letters.schema)|"
                            r"(?:laws|interps)/[^/]+|versions/[^/]+/[^/]+)\.json", key):
            raise ValueError(f"Unknown public data type {key}")
        data[key] = json.loads(path.read_text())
    manifest = data["manifest.json"]
    for collection, count, folder in [("interps", "interps", "interps"), ("laws", "laws", "laws")]:
        rows = data[f"search-{collection}.json"]
        if not rows or len(rows) != manifest["counts"][count]:
            raise ValueError(f"Incomplete {folder}")
        for row in rows:
            if data[f"{folder}/{row['id']}.json"]["id"] != row["id"]:
                raise ValueError("Index mismatch")
    if data["api/v1/index.json"]["built_at"] != manifest["built_at"]:
        raise ValueError("Mismatched catalog")
    index = (DIST / "index.html").read_text()
    scripts = list((DIST / "assets").glob("*.js"))
    if len(scripts) != 1 or 'type="module" crossorigin' not in index:
        raise ValueError("Check offline script loading after bundler change")
    offline = index.replace('<script type="module" crossorigin', '<script defer src="./snapshot.js"></script>\n    <script defer')
    checksums = []
    for name in ("agri-offline.zip", "agri-json.zip"):
        path = out / name
        with ZipFile(path, "w", compression=ZIP_DEFLATED, compresslevel=6) as z:
            z.write(ROOT / "docs/data-licenses.md", "data-licenses.md")
            z.write(ROOT / "docs/deployment.md", "README.md")
            for key in data:
                z.write(DIST / "data" / key, "data/" + key)
            if name == "agri-offline.zip":
                z.write(DIST / "index.html", "index.html")
                z.writestr("offline.html", offline)
                z.writestr("THIRD-PARTY.txt", licenses())
                z.writestr("snapshot.js", "window.agriOffline=" +
                           json.dumps({k: v for k, v in data.items() if k != "list-interps.json"}, ensure_ascii=False, separators=(",", ":")) + ";")
                for pattern in ("assets/*.css", "assets/*.js", "forms/shared-*.docx", "forms/shared-*.pdf", "guides/*.pdf", "guides/*.png"):
                    files = sorted(DIST.glob(pattern))
                    if not files:
                        raise ValueError(f"Missing {pattern}")
                    for file in files:
                        z.write(file, file.relative_to(DIST).as_posix())
        with ZipFile(path) as z:
            if z.testzip() is not None:
                raise ValueError(f"Broken archive {path}")
        checksums.append(sha256(path.read_bytes()).hexdigest() + "  " + name)
    (out / "SHA256SUMS").write_text("\n".join(checksums) + "\n")
    print(manifest["built_at"], manifest["counts"])


if __name__ == "__main__":
    package(Path(sys.argv[1]))
