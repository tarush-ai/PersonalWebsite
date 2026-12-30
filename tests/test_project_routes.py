"""Isolated routing checks; no credentials, model calls or visitor writes."""
import os
os.environ['PYTHON_DOTENV_DISABLED'] = '1'
os.environ.pop('DATABASE_URL', None)
import tempfile
import unittest
from pathlib import Path
import server

class ProjectRoutes(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.original_root = server.ROOT
        server.ROOT = Path(self.temp.name)
        (server.ROOT / '404.html').write_text('not found')
        folder = server.ROOT / 'fittingcorpus'
        (folder / 'assets').mkdir(parents=True)
        (folder / 'index.html').write_text('<a href="assets/style.css">Paper</a>')
        (folder / 'assets/style.css').write_text('body {}')
        (folder / '.secret.json').write_text('private')
        (folder / 'server.py').write_text('private')
        (server.ROOT / 'private.txt').write_text('private')
        (folder / 'escape.txt').symlink_to(server.ROOT / 'private.txt')
        self.client = server.app.test_client()

    def tearDown(self):
        server.ROOT = self.original_root
        self.temp.cleanup()

    def test_redirect_preserves_query(self):
        response = self.client.get('/fittingcorpus?ref=paper')
        self.assertEqual(response.status_code, 308)
        self.assertEqual(response.headers['Location'], '/fittingcorpus/?ref=paper')

    def test_html_and_relative_asset_unchanged(self):
        with self.client.get('/fittingcorpus/') as response:
            self.assertEqual(response.data, b'<a href="assets/style.css">Paper</a>')
        with self.client.get('/fittingcorpus/assets/style.css') as response:
            self.assertEqual(response.data, b'body {}')

    def test_private_files_and_escape_blocked(self):
        for path in ['.secret.json', 'server.py', '../private.txt', 'escape.txt', 'missing.css']:
            with self.subTest(path=path):
                with self.client.get('/fittingcorpus/' + path) as response:
                    self.assertEqual(response.status_code, 404)

    def test_research_alias_preserves_source_assets_and_guards(self):
        response = self.client.get('/research/fittingcorpus?ref=paper')
        self.assertEqual(response.headers['Location'], '/research/fittingcorpus/?ref=paper')
        for suffix in ['', 'assets/style.css', '.secret.json', 'server.py', '../private.txt', 'escape.txt']:
            with self.subTest(suffix=suffix):
                with self.client.get('/research/fittingcorpus/' + suffix) as alias:
                    with self.client.get('/fittingcorpus/' + suffix) as original:
                        self.assertEqual(alias.status_code, original.status_code)
                        self.assertEqual(alias.data, original.data)

class BetweenCheckpointsRoutes(unittest.TestCase):
    """The article answers at /between-checkpoints/ and /research/between-checkpoints/."""
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.original_root = server.ROOT
        server.ROOT = Path(self.temp.name)
        (server.ROOT / '404.html').write_text('not found')
        folder = server.ROOT / 'between-checkpoints'
        (folder / 'data').mkdir(parents=True)
        (folder / 'static/js').mkdir(parents=True)
        (folder / 'index.html').write_text('<script type="module" src="static/js/main.js"></script>')
        (folder / 'static/js/main.js').write_text('export {}')
        (folder / 'data/f-series.bin').write_bytes(bytes(range(16)))
        (folder / 'data/bc.sqlite').write_bytes(b'SQLite format 3\x00')
        (folder / 'static/sql-wasm.wasm').write_bytes(b'\x00asm\x01\x00\x00\x00')
        (folder / 'data/.hidden.json').write_text('private')
        (server.ROOT / 'private.txt').write_text('private')
        self.client = server.app.test_client()

    def tearDown(self):
        server.ROOT = self.original_root
        self.temp.cleanup()

    def test_both_roots_serve_the_page(self):
        for root in ('/between-checkpoints/', '/research/between-checkpoints/'):
            with self.subTest(root=root):
                with self.client.get(root) as response:
                    self.assertEqual(response.status_code, 200)
                    self.assertIn(b'main.js', response.data)

    def test_trailing_slash_redirect(self):
        for root in ('/between-checkpoints', '/research/between-checkpoints'):
            with self.subTest(root=root):
                response = self.client.get(root + '?W=7460')
                self.assertEqual(response.status_code, 308)
                self.assertEqual(response.headers['Location'], root + '/?W=7460')

    def test_bin_fetch(self):
        for root in ('/between-checkpoints/', '/research/between-checkpoints/'):
            with self.subTest(root=root):
                with self.client.get(root + 'data/f-series.bin') as response:
                    self.assertEqual(response.status_code, 200)
                    self.assertEqual(response.mimetype, 'application/octet-stream')
                    self.assertEqual(response.data, bytes(range(16)))

    def test_database_and_wasm(self):
        with self.client.get('/between-checkpoints/data/bc.sqlite') as response:
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.mimetype, 'application/octet-stream')
        with self.client.get('/research/between-checkpoints/static/sql-wasm.wasm') as response:
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.mimetype, 'application/wasm')

    def test_dotfile_and_traversal_404(self):
        for root in ('/between-checkpoints/', '/research/between-checkpoints/'):
            for path in ('data/.hidden.json', '../private.txt', 'data/../../private.txt', 'missing.bin'):
                with self.subTest(root=root, path=path):
                    with self.client.get(root + path) as response:
                        self.assertEqual(response.status_code, 404)

if __name__ == '__main__':
    unittest.main()
