"""Keep the exported arcade catalog on the maintained standalone game builds.

The original export inlines its own Three.js runtime and stale HTML for seven
games. Retain covers/catalog metadata and use the canonical local game URLs.
This transformation is idempotent and rejects unexpected catalog entries.
"""
import base64
import json
from pathlib import Path
import re

catalog = Path(__file__).resolve().parents[1] / 'public/games/brightoria/arcade-3d.html'
paths = {
    'Taman Fathah 3D': 'pulau-fathah',
    'Pulau Kasrah 3D': 'pulau-kasrah',
    'Pulau Dhammah 3D': 'pulau-dhammah',
    'Gua Sukun & Tanwin 3D': 'pulau-sukun',
    'Kebun Syaddah 3D': 'pulau-syaddah',
    'Lintasan Mad 3D': 'lintasan-mad',
    'Kota Al 3D': 'kota-al',
}
source = catalog.read_text()
match = re.search(r'(<script type="application/json" id="data">)(.*?)(</script>)', source, re.S)
assert match, 'Arcade catalog data missing'
data = json.loads(match[2])
assert {game['title'] for game in data['games']} == set(paths), 'Unexpected catalog entries'
for game in data['games']:
    path = paths[game['title']] + '-3d.html'
    assert (catalog.parent / path).is_file(), path
    game['url'] = '/games/brightoria/' + paths[game['title']] + '-3d?v=20261130-19'
    cover = game.get('cover', '')
    if cover.startswith('data:image/jpeg;base64,'):
        cover_path = catalog.parent / 'covers' / (paths[game['title']] + '.jpg')
        cover_path.parent.mkdir(exist_ok=True)
        cover_path.write_bytes(base64.b64decode(cover.split(',', 1)[1], validate=True))
        game['cover'] = '/games/brightoria/covers/' + cover_path.name
    elif cover.startswith('/games/brightoria/covers/'):
        assert (catalog.parent / 'covers' / cover.rsplit('/', 1)[1]).is_file(), cover
    game.pop('html', None)
data['runtimes'] = {}
encoded = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
updated = source[:match.start(2)] + encoded + source[match.end(2):]
catalog.write_text(updated)
print(f'Arcade catalog: {len(source.encode()):,} -> {len(updated.encode()):,} bytes; seven canonical game URLs')
