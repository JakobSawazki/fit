from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit, unquote

root = Path(__file__).resolve().parents[1]
chapter_ids = {'start', 'lernkarten', 'wochenplan', 'ordnen', 'motivation', 'klassenarbeit', 'portfolio'}


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.path, self.ids, self.refs = path, set(), []
        self.chapter = None
        self.questions = 0
        self.proof = 0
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
        if tag == 'body':
            self.chapter = a.get('data-fit-chapter')
        if self.chapter and tag == 'fieldset' and 'data-answer' in a:
            self.questions += 1
            assert a['data-answer'] in {'0', '1', '2'} and a.get('data-feedback')
        if tag == 'input' and a.get('name') == 'geuebt':
            self.proof += 1
        if 'data-fit-lesson' in a:
            assert 'hidden' in a
            self.lesson += 1
        if tag == 'form':
            assert not {'action', 'method', 'target'} & a.keys(), (self.path, a)
            assert 'data-fit-check' in a, (self.path, a)
        for key in ('href', 'src'):
            if key in a:
                self.refs.append(a[key])
        assert tag != 'iframe', self.path


pages = {p: Page(p) for p in root.rglob('*.html')}
assert set(pages) == {
    root / name
    for name in ('index.html', 'lernen.html', 'arbeitsvorlagen.html', 'selbstcheck.html',
                 *(f'kapitel/{id}.html' for id in chapter_ids))
}
for path, page in pages.items():
    for ref in page.refs:
        ref = urlsplit(ref)
        assert not ref.netloc and not ref.scheme and not ref.path.startswith('/')
        target = (path.parent / unquote(ref.path)).resolve() if ref.path else path
        assert target.is_relative_to(root) and target.is_file(), (path, target)
        if ref.fragment:
            assert target in pages and unquote(ref.fragment) in pages[target].ids, (target, ref.fragment)
    if path.parent.name == 'kapitel':
        assert page.chapter == path.stem
        assert page.questions == 3 and page.proof == 1 and page.lesson == 1
        assert {'beispiel', 'aufgabe', 'kapitelcheck'} <= page.ids

assert {'weg', 'lernweg', 'material'} <= pages[root / 'index.html'].ids
assert {'jetzt', 'methoden', 'faecher', 'englisch', 'mathe', 'wirtschaft', 'text', 'klassenarbeit',
        'lernzettel', 'plan-woche', 'plan-fuenf', 'plan-drei', 'plan-morgen', 'routine',
        'fuenf-tage', 'eigenes-blatt'} <= pages[root / 'lernen.html'].ids
assert {'lernen.html', 'arbeitsvorlagen.html', 'selbstcheck.html'} <= set(pages[root / 'index.html'].refs)
for name in ('fit-hero.webp', 'fit-karten.webp', 'fit-plan.webp'):
    assert (root / 'assets' / name).stat().st_size < 200_000
script = '\n'.join(p.read_text(encoding='utf-8') for p in (root / 'assets').glob('*.js'))
assert all(x not in script for x in ('fetch(', 'XMLHttpRequest', 'sendBeacon', 'WebSocket'))
assert not any(f.suffix.lower() in {'.pdf', '.pptx', '.docx', '.one', '.onepkg'} for f in root.rglob('*'))
print('OK: 11 Seiten, Kapitelchecks, relative Verweise, lokale Bilder, keine Schuloriginale oder Netzwerkübertragung.')
