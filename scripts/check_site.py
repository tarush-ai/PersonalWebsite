#!/usr/bin/env python3
"""Check public HTML links against Flask without credentials or API requests."""
import os
import sys
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit, unquote

os.environ['PYTHON_DOTENV_DISABLED'] = '1'
os.environ.pop('DATABASE_URL', None)
REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO))
import server

class Page(HTMLParser):
    def __init__(self, text):
        super().__init__()
        self.refs, self.ids = [], []
        self.feed(text)
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if 'id' in attrs:
            self.ids.append(attrs['id'])
        for key in ('href', 'src'):
            if key in attrs:
                self.refs.append(attrs[key])

# Local-only review material (gitignored and excluded from the image) is not part of the public site.
LOCAL_ONLY = ('rmp/', 'between-checkpoints/approved/', 'between-checkpoints/candidate/', 'between-checkpoints/edition/',
              'between-checkpoints/expanded/', 'between-checkpoints/local-review/', 'between-checkpoints/optimizer-steps/',
              'between-checkpoints/review/', 'between-checkpoints/beyond-1224/')
public = lambda p: not p.relative_to(server.ROOT).as_posix().startswith(LOCAL_ONLY)

client = server.app.test_client()
errors = []
count = 0
for path in filter(public, server.ROOT.rglob('*.html')):
    relative = path.relative_to(server.ROOT).as_posix()
    url = '/' + relative
    page = Page(path.read_text())
    if len(page.ids) != len(set(page.ids)):
        errors.append(f'{relative}: duplicate IDs')
    for ref in page.refs:
        parts = urlsplit(urljoin('http://local' + url, ref))
        if parts.netloc != 'local' or parts.scheme not in ('http', 'https'):
            continue
        response = client.get(parts.path, follow_redirects=True)
        count += 1
        if response.status_code != 200:
            errors.append(f'{relative}: {ref}: HTTP {response.status_code}')
        elif parts.fragment and response.mimetype == 'text/html':
            if unquote(parts.fragment) not in Page(response.get_data(as_text=True)).ids:
                errors.append(f'{relative}: missing anchor {ref}')
for prefix in ('/fittingcorpus/', '/research/fittingcorpus/'):
    for path in (server.ROOT / 'fittingcorpus').rglob('*'):
        if path.is_file():
            url = prefix + path.relative_to(server.ROOT / 'fittingcorpus').as_posix()
            response = client.get(url)
            if response.status_code != 200 or response.data != path.read_bytes():
                errors.append(f'Paper alias differs: {url}')
for path in ('/.env', '/context/RESEARCHDIRECTIONS.md', '/scripts/check_site.py', '/.local-review/page-review.md', '/server.py'):
    if client.get(path).status_code != 404:
        errors.append(f'Private path exposed: {path}')
# ---- Between Checkpoints article ----
import json
import re
BC = server.ROOT / 'between-checkpoints'
if BC.is_dir():
    size = sum(f.stat().st_size for f in filter(public, BC.rglob('*')) if f.is_file())
    if size > 120_000_000:
        errors.append(f'between-checkpoints is {size:,} bytes, over the 120 MB hard cap')
    excluded = re.compile(r'(examples\.json|translate\.json|\.request$|\.stdout$|\.stderr$|\.receipt\.json$|\.broker$|\.job$|'
                          r'authorization\.json|inventory\.json|operator\.lock|^tile-)', re.I)
    for f in filter(public, BC.rglob('*')):
        if not f.is_file():
            continue
        if excluded.search(f.name) or re.search(r'\d{19}', f.name):
            errors.append(f'Excluded filename shipped: {f.relative_to(server.ROOT)}')
        if f.suffix in ('.html', '.js', '.json', '.css', '.csv', '.txt') and b'atlasAccept(' in f.read_bytes():
            errors.append(f'Wrapped atlas file shipped (atlasAccept): {f.relative_to(server.ROOT)}')
    prov = BC / 'data' / 'PROVENANCE.json'
    listed = {e['file'] for e in json.loads(prov.read_text())['files']} if prov.exists() else set()
    for f in (BC / 'data').glob('*'):
        if f.name != 'PROVENANCE.json' and f'data/{f.name}' not in listed:
            errors.append(f'No PROVENANCE.json entry: data/{f.name}')
    for root in ('/between-checkpoints/', '/research/between-checkpoints/', '/between-checkpoints/data/bc.sqlite', '/between-checkpoints/static/sql-wasm.wasm', '/between-checkpoints/data/rows/B14U639.bin', '/between-checkpoints/data/b14u639-panel.bin'):
        if client.get(root).status_code != 200:
            errors.append(f'Article root does not load: {root}')
print(f'{count} internal references checked; paper aliases and private paths checked.')
for error in errors:
    print(error)
sys.exit(bool(errors))
