"""Package only the Chrome extension, and compare the archive with its sources."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile
import json

root = Path(__file__).resolve().parents[1]
source = root / 'extension'
manifest = json.loads((source / 'manifest.json').read_text())
version = manifest['version']
target = root / 'dist' / f'WarsClassic-{version}.zip'
target.parent.mkdir(exist_ok=True)
files = {p.relative_to(source).as_posix(): p for p in source.rglob('*') if p.is_file()}
with ZipFile(target, 'w', compression=ZIP_DEFLATED) as archive:
    for name in sorted(files):
        archive.write(files[name], name)
with ZipFile(target) as archive:
    if set(archive.namelist()) != set(files):
        raise RuntimeError('Archive file list mismatch')
    for name, path in files.items():
        if archive.read(name) != path.read_bytes():
            raise RuntimeError(f'Archive content mismatch: {name}')
print(f'Verified {len(files)} files in {target}')
