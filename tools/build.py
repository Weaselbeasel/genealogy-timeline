#!/usr/bin/env python3
"""Assemble the shipped app from src/.

    python3 tools/build.py            writes index.html and sw.js (the files GitHub Pages serves)
    python3 tools/build.py --artifact also writes dist/artifact.html (the claude.ai page, with the Bible example embedded)

The shipped app is one self-contained file. Fonts are embedded so it works offline.
The service-worker cache name is a hash of index.html, so every change to the app refreshes
installed copies without anyone having to bump a number by hand.
"""
import base64, hashlib, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def p(*a): return os.path.join(ROOT, *a)
def read(path, mode='r'):
    with open(path, mode, **({} if 'b' in mode else {'encoding': 'utf-8'})) as f: return f.read()
def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8', newline='\n') as f: f.write(text)

FONTS = [
    ('IBM Plex Sans', 400, 'ibm-plex-sans', 'ibm-plex-sans-latin-400-normal.woff2'),
    ('IBM Plex Sans', 500, 'ibm-plex-sans', 'ibm-plex-sans-latin-500-normal.woff2'),
    ('IBM Plex Sans', 600, 'ibm-plex-sans', 'ibm-plex-sans-latin-600-normal.woff2'),
    ('IBM Plex Mono', 400, 'ibm-plex-mono', 'ibm-plex-mono-latin-400-normal.woff2'),
    ('IBM Plex Mono', 500, 'ibm-plex-mono', 'ibm-plex-mono-latin-500-normal.woff2'),
    ('Instrument Serif', 400, 'instrument-serif', 'instrument-serif-latin-400-normal.woff2'),
]
BLANK = {"nodes": [], "edges": [], "events": [], "tags": [], "circles": [], "lanes": [], "collapsed": [], "v": 2}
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

def font_css():
    out = []
    for name, weight, pkg, file in FONTS:
        path = p('node_modules', '@fontsource', pkg, 'files', file)
        if not os.path.exists(path):
            sys.exit('Missing font %s. Run "npm ci" first.' % path)
        b64 = base64.b64encode(read(path, 'rb')).decode()
        out.append("@font-face{font-family:'%s';font-weight:%d;font-style:normal;font-display:swap;"
                   "src:url(data:font/woff2;base64,%s) format('woff2')}\n" % (name, weight, b64))
    return ''.join(out)

def seeded(template, data):
    """The template carries /*SEED*/null where the starting data goes."""
    if '/*SEED*/null' not in template: sys.exit('src/template.html has lost its /*SEED*/null marker.')
    return template.replace('/*SEED*/null', json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/'))

def build_app(template):
    u = seeded(template, BLANK)
    u = re.sub(r'<link rel="stylesheet" href="https://fonts.googleapis.com[^>]*>\n', '', u, count=1)
    u = u.replace('<style>\n', '<style>\n' + font_css() + ':root{padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}\n', 1)
    u = u.replace('<meta name="claude:viewport-fit-sides" content="cover">\n', '')
    i = u.index('<div id="app">')
    return HEAD + u[:i] + '</head><body>\n' + u[i:] + '\n' + SW_REGISTER + '</body></html>\n'

def main():
    template = read(p('src', 'template.html'))
    html = build_app(template)
    write(p('index.html'), html)
    cache = 'gtm-' + hashlib.sha256(html.encode('utf-8')).hexdigest()[:10]
    sw = read(p('sw.js'))
    sw = re.sub(r"const V='[^']*';", "const V='%s';" % cache, sw, count=1)
    write(p('sw.js'), sw)
    print('index.html  %d bytes   cache %s' % (len(html.encode('utf-8')), cache))
    if '--artifact' in sys.argv:
        bible = json.loads(read(p('tests', 'fixtures', 'bible-current.json')))
        write(p('dist', 'artifact.html'), seeded(template, bible))
        print('dist/artifact.html written')

if __name__ == '__main__':
    main()
