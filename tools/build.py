#!/usr/bin/env python3
"""Assemble the shipped app from src/.

    python3 tools/build.py            writes index.html and sw.js (the files GitHub Pages serves)
    python3 tools/build.py --artifact also writes dist/artifact.html (the claude.ai page, with the Bible example embedded)

The shipped app is one self-contained file. Fonts are embedded so it works offline.
The script is kept in src/js/ as one file per area. The files share one scope: they are joined, in the order of
SCRIPT_FILES below, inside a single function, so a name declared in one file can be used in the others.
The service-worker cache name is a hash of index.html, so every change to the app refreshes
installed copies without anyone having to bump a number by hand.
"""
import base64, hashlib, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def project_path(*parts):
    return os.path.join(ROOT, *parts)


def read(path, mode='r'):
    with open(path, mode, **({} if 'b' in mode else {'encoding': 'utf-8'})) as f:
        return f.read()


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)


# Order matters: code that runs at start-up (boot.js last) needs everything before it.
SCRIPT_FILES = [
    'constants', 'core', 'dates', 'schema', 'state', 'index', 'filters', 'tree-layout', 'tree-draw', 'tree-pointer',
    'timeline-layout', 'timeline-draw', 'selection', 'lines', 'rail', 'groups-dialog', 'inspector', 'editing', 'views',
    'data', 'actions', 'events', 'boot',
]
STYLE_MARKER = '/*APP_STYLES*/'
SCRIPT_MARKER = '/*APP_SCRIPT*/'
SEED_MARKER = re.compile(r'/\*SEED\*/\s*null')
SCHEMA_VERSION_PATTERN = r'const SCHEMA_VERSION = (\d+);'

FONTS = [
    ('IBM Plex Sans', 400, 'ibm-plex-sans', 'ibm-plex-sans-latin-400-normal.woff2'),
    ('IBM Plex Sans', 500, 'ibm-plex-sans', 'ibm-plex-sans-latin-500-normal.woff2'),
    ('IBM Plex Sans', 600, 'ibm-plex-sans', 'ibm-plex-sans-latin-600-normal.woff2'),
    ('IBM Plex Mono', 400, 'ibm-plex-mono', 'ibm-plex-mono-latin-400-normal.woff2'),
    ('IBM Plex Mono', 500, 'ibm-plex-mono', 'ibm-plex-mono-latin-500-normal.woff2'),
    ('Instrument Serif', 400, 'instrument-serif', 'instrument-serif-latin-400-normal.woff2'),
]
HEAD = '''<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0d6b78">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Genealogy">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<link rel="icon" href="icon-192.png">
'''
SW_REGISTER = "<script>if('serviceWorker' in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('sw.js').catch(function(){});});}</script>\n"


def app_script():
    """Join src/js/*.js into one function, so the files share a scope but nothing leaks onto the page."""
    on_disk = {name[:-3] for name in os.listdir(project_path('src', 'js')) if name.endswith('.js')}
    listed = set(SCRIPT_FILES)
    if on_disk != listed:
        sys.exit('src/js and SCRIPT_FILES in tools/build.py disagree. Missing from the list: %s. Missing on disk: %s.'
                 % (sorted(on_disk - listed), sorted(listed - on_disk)))
    parts = ['/* ===== src/js/%s.js ===== */\n%s' % (name, read(project_path('src', 'js', name + '.js')))
             for name in SCRIPT_FILES]
    return "(function () {\n'use strict';\n" + '\n'.join(parts) + '})();'


def schema_version():
    match = re.search(SCHEMA_VERSION_PATTERN, read(project_path('src', 'js', 'constants.js')))
    if not match:
        sys.exit('src/js/constants.js has lost its SCHEMA_VERSION line.')
    return int(match.group(1))


def blank_data():
    return {"nodes": [], "edges": [], "events": [], "tags": [], "circles": [], "lanes": [], "collapsed": [],
            "v": schema_version()}


def font_css():
    out = []
    for name, weight, package, file in FONTS:
        path = project_path('node_modules', '@fontsource', package, 'files', file)
        if not os.path.exists(path):
            sys.exit('Missing font %s. Run "npm ci" first.' % path)
        b64 = base64.b64encode(read(path, 'rb')).decode()
        out.append("@font-face{font-family:'%s';font-weight:%d;font-style:normal;font-display:swap;"
                   "src:url(data:font/woff2;base64,%s) format('woff2')}\n" % (name, weight, b64))
    return ''.join(out)


DARK_THEME = re.compile(r"^:root\[data-theme='dark'\] \{\n(.*?)\n\}\n", re.S | re.M)


def with_device_dark_theme(css):
    """The stylesheet writes the dark theme once, for data-theme="dark". The same values also apply when the device
    prefers dark and the page has not chosen a theme, so that block is added here rather than kept twice by hand."""
    match = DARK_THEME.search(css)
    if not match:
        sys.exit("src/css/app.css has lost its :root[data-theme='dark'] block.")
    body = '\n'.join('  ' + line if line else line for line in match.group(1).split('\n'))
    device = "@media (prefers-color-scheme: dark) {\n  :root:not([data-theme='light']) {\n%s\n  }\n}\n" % body
    return css[:match.start()] + device + css[match.start():]


def assembled_template():
    template = read(project_path('src', 'template.html'))
    for marker in (STYLE_MARKER, SCRIPT_MARKER):
        if marker not in template:
            sys.exit('src/template.html has lost its %s marker.' % marker)
    styles = with_device_dark_theme(read(project_path('src', 'css', 'app.css'))).rstrip('\n')
    template = template.replace(STYLE_MARKER, styles, 1)
    return template.replace(SCRIPT_MARKER, app_script().replace('</script', '<\\/script'), 1)


def seeded(template, data):
    """The script carries /*SEED*/null where the starting data goes."""
    if not SEED_MARKER.search(template):
        sys.exit('src/js/core.js has lost its /*SEED*/ null marker.')
    seed = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    return SEED_MARKER.sub(lambda _match: seed, template, count=1)


def build_app(template):
    page = seeded(template, blank_data())
    page = re.sub(r'<link rel="stylesheet" href="https://fonts.googleapis.com[^>]*>\n', '', page, count=1)
    page = page.replace('<style>\n', '<style>\n' + font_css() + ':root{padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}\n', 1)
    page = page.replace('<meta name="claude:viewport-fit-sides" content="cover">\n', '')
    body_start = page.index('<div id="app">')
    return HEAD + page[:body_start] + '</head><body>\n' + page[body_start:] + '\n' + SW_REGISTER + '</body></html>\n'


def artifact_page(template, data):
    """The claude.ai page: a complete document with the example data built in. Fonts come from Google Fonts, which
    claude.ai pages may load, and there is no offline cache, which claude.ai pages cannot use."""
    page = seeded(template, data)
    page = page.replace('<style>\n', '<style>\n:root{padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}\n', 1)
    page = page.replace('<meta name="claude:viewport-fit-sides" content="cover">\n', '')
    body_start = page.index('<div id="app">')
    head = ('<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8">\n'
            '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n')
    return head + page[:body_start] + '</head><body>\n' + page[body_start:] + '\n</body></html>\n'


def main():
    template = assembled_template()
    html = build_app(template)
    write(project_path('index.html'), html)
    cache = 'gtm-' + hashlib.sha256(html.encode('utf-8')).hexdigest()[:10]
    sw = read(project_path('sw.js'))
    sw = re.sub(r"const CACHE_NAME = '[^']*';", "const CACHE_NAME = '%s';" % cache, sw, count=1)
    write(project_path('sw.js'), sw)
    print('index.html  %d bytes   cache %s' % (len(html.encode('utf-8')), cache))
    if '--artifact' in sys.argv:
        bible = json.loads(read(project_path('tests', 'fixtures', 'bible-current.json')))
        write(project_path('dist', 'artifact.html'), artifact_page(template, bible))
        print('dist/artifact.html written')


if __name__ == '__main__':
    main()
