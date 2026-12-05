import json
import re
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit, unquote

root = Path(__file__).resolve().parents[1]
chapter_ids = {'start', 'lernkarten', 'wochenplan', 'ordnen', 'motivation', 'klassenarbeit', 'portfolio'}


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.path, self.ids, self.refs = path, set(), []
        self.chapter = None
        self.questions = 0
        self.proof = 0
        self.blocks = []
        self.photos = []
        self.sketches = 0
        self.games = 0
        self.versions = 0
        self.brand_links = 0
        self.lesson = 0
        source = path.read_text(encoding='utf-8')
        assert 'sharepoint.com' not in source.lower()
        self.feed(source)

    def handle_starttag(self, tag, attributes):
        a = dict(attributes)
        if 'id' in a:
            assert a['id'] not in self.ids, (self.path, a['id'])
            self.ids.add(a['id'])
        if tag == 'img':
            assert 'alt' in a and a.get('width') and a.get('height'), (self.path, a)
            if 'fit-chapter-photo' in a.get('class', ''):
                self.photos.append(a['src'])
        if tag == 'body':
            self.chapter = a.get('data-fit-chapter')
        if self.chapter and tag == 'fieldset' and 'data-answer' in a:
            self.questions += 1
            assert a['data-answer'] in {'0', '1', '2'} and a.get('data-feedback')
        if 'data-block-confirm' in a:
            self.proof += 1
        if 'data-fit-block' in a:
            assert 'hidden' in a
            self.blocks.append(a['id'])
        if 'data-fit-game' in a:
            self.games += 1
        if tag == 'canvas' and a.get('aria-label'):
            self.sketches += 1
        if 'data-fit-versions' in a:
            self.versions += 1
        if tag == 'a' and a.get('href') == 'https://jakobsawazki.github.io/sawazki-electronics/':
            self.brand_links += 1
        if 'data-fit-lesson' in a:
            assert 'hidden' in a
            self.lesson += 1
        if tag == 'form':
            assert not {'action', 'method', 'target'} & a.keys(), (self.path, a)
            if self.path.name == 'lehrkraft.html':
                assert 'data-review-form' in a and 'hidden' in a and a.get('autocomplete') == 'off'
            else:
                assert 'data-fit-check' in a, (self.path, a)
        if self.path.name == 'lehrkraft.html' and tag in {'input', 'textarea', 'select'}:
            assert 'name' not in a, (self.path, a)
        for key in ('href', 'src'):
            if key in a:
                self.refs.append(a[key])
        assert tag != 'iframe', self.path


pages = {p: Page(p) for p in root.rglob('*.html')}
assert set(pages) == {
    root / name
    for name in ('index.html', 'lernen.html', 'arbeitsvorlagen.html', 'selbstcheck.html', 'lehrkraft.html',
                 *(f'kapitel/{id}.html' for id in chapter_ids))
}
for path, page in pages.items():
    assert page.versions == 1 and page.brand_links == 1
    for ref in page.refs:
        if ref == 'https://jakobsawazki.github.io/sawazki-electronics/':
            continue
        ref = urlsplit(ref)
        assert not ref.netloc and not ref.scheme and not ref.path.startswith('/')
        target = (path.parent / unquote(ref.path)).resolve() if ref.path else path
        assert target.is_relative_to(root) and target.is_file(), (path, target)
        if ref.fragment:
            assert target in pages and unquote(ref.fragment) in pages[target].ids, (target, ref.fragment)
    if path.parent.name == 'kapitel':
        assert page.chapter == path.stem
        assert page.questions == 3 and page.proof == 3 and page.lesson == 1
        assert page.blocks == ['beispiel', 'aufgabe', 'transfer', 'kapitelcheck']
        assert len(page.photos) == page.sketches == page.games == 1

assert {'weg', 'lernweg', 'material'} <= pages[root / 'index.html'].ids
assert {'jetzt', 'methoden', 'faecher', 'englisch', 'mathe', 'wirtschaft', 'text', 'klassenarbeit',
        'lernzettel', 'plan-woche', 'plan-fuenf', 'plan-drei', 'plan-morgen', 'routine',
        'fuenf-tage', 'eigenes-blatt'} <= pages[root / 'lernen.html'].ids
assert {'lernen.html', 'arbeitsvorlagen.html', 'selbstcheck.html', 'lehrkraft.html'} <= set(pages[root / 'index.html'].refs)
chapter_photos = {photo for page in pages.values() for photo in page.photos}
assert len(chapter_photos) == len(chapter_ids)
for name in {'fit-hero-dranbleiben.webp', *(Path(photo).name for photo in chapter_photos)}:
    assert (root / 'assets' / name).stat().st_size < 200_000
assert (root / 'assets' / 'atkinson-next.ttf').is_file()
assert 'SIL OPEN FONT LICENSE' in (root / 'assets' / 'atkinson-ofl.txt').read_text(encoding='utf-8')
script = '\n'.join(p.read_text(encoding='utf-8') for p in (root / 'assets').glob('*.js'))
assert all(x not in script for x in ('fetch(', 'XMLHttpRequest', 'sendBeacon', 'WebSocket'))
assert not any(f.suffix.lower() in {'.pdf', '.pptx', '.docx', '.one', '.onepkg'} for f in root.rglob('*'))
teacher_html = (root / 'lehrkraft.html').read_text(encoding='utf-8')
teacher_script = (root / 'assets' / 'lehrkraft.js').read_text(encoding='utf-8')
assert "form-action 'none'" in teacher_html and "connect-src 'none'" in teacher_html
assert all(x not in teacher_script for x in ('localStorage', 'sessionStorage', 'indexedDB', 'document.cookie'))
assert "'pagehide', reset" in teacher_script and 'summary.replaceChildren()' in teacher_script
print('OK: 12 Seiten, lokaler Lehrkraftbogen, 7 Kapitelfotos, Blockreihenfolge, Skizzen, Versionszugang, lokale Ressourcen.')

offline_source = (root / 'fit-offline-worker.js').read_text(encoding='utf-8')
offline_list = json.loads(re.search(r'const resources = (\[[^;]+\]);', offline_source).group(1))
offline_pages = {page.relative_to(root).as_posix() for page in pages if page.name != 'lehrkraft.html'}
offline_assets = {resource for path, page in pages.items() if path.name != 'lehrkraft.html'
                  for ref in page.refs
                  if (resource := urljoin(path.relative_to(root).as_posix(), ref)).startswith('assets/')}
offline_assets.add('assets/atkinson-next.ttf')
assert len(offline_list) == len(set(offline_list)), 'Duplicate precache entries'
assert set(offline_list) == offline_pages | offline_assets
offline_version = re.search(r"const cacheName = cachePrefix \+ '([\d.]+)'", offline_source).group(1)
assert all(f'Version {offline_version}</button>' in path.read_text(encoding='utf-8') for path in pages)
print('OK: Offline-Liste deckt alle Lernseiten und ihren exakten Ressourcenstand ab.')
