#!/usr/bin/env python3
"""Draws the PDIGURU logo set, favicons, social image and page hero images.
Run: python3 scripts/make-images.py   (needs: pip install cairosvg pillow)
Hero images are made for every guide, brand and tool page listed in HEROES."""
import json, os, re, textwrap, cairosvg, io
from PIL import Image
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W = json.load(open(f'{R}/src/data/wordmark.json'))
GREEN, DEEP, INK, EYE = '#37b34a', '#1b7f33', '#14191a', '#253138'
IMG, HERO, BRAND = f'{R}/src/assets/img', f'{R}/src/assets/hero', f'{R}/src/brand'
for d in (IMG, HERO, BRAND): os.makedirs(d, exist_ok=True)

def icon(car='#111', lens='#eef3ef', g=GREEN, eye=EYE):
    return f'''<path d="M19 5h26c2.2 0 3.6 1 4.3 3l3.2 9H11.5l3.2-9c.7-2 2.1-3 4.3-3z" fill="{car}"/><path d="M10 15h44a6 6 0 0 1 6 6v14a6 6 0 0 1-6 6h-2v3a3 3 0 0 1-3 3h-6a3 3 0 0 1-3-3v-3H24v3a3 3 0 0 1-3 3h-6a3 3 0 0 1-3-3v-3h-2a6 6 0 0 1-6-6V21a6 6 0 0 1 6-6z" fill="{car}"/><rect x="7.5" y="17" width="21" height="15" rx="5" fill="{lens}" stroke="{g}" stroke-width="3.6"/><rect x="35.5" y="17" width="21" height="15" rx="5" fill="{lens}" stroke="{g}" stroke-width="3.6"/><path d="M28 20.5c1.4-1.3 6.6-1.3 8 0" fill="none" stroke="{g}" stroke-width="3.4" stroke-linecap="round"/><path d="M3 18.6h5M56 18.6h5" stroke="{g}" stroke-width="3.4" stroke-linecap="round"/><circle cx="18" cy="24.8" r="4.4" fill="{eye}"/><circle cx="46" cy="24.8" r="4.4" fill="{eye}"/><circle cx="16.6" cy="23.3" r="1.4" fill="#fff"/><circle cx="44.6" cy="23.3" r="1.4" fill="#fff"/>'''

def word(x, y, h, ink=INK, g=GREEN):
    s = h / 778
    grp = lambda ps, c: f'<g fill="{c}" transform="translate({x:.2f} {y:.2f}) scale({s:.5f} {-s:.5f})">' + ''.join(f'<path transform="translate({dx} 0)" d="{d}"/>' for dx, d in ps) + '</g>'
    return grp(W['pdi'], ink) + grp(W['guru'], g), W['w'] * s

svg = lambda w, h, b: f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.0f} {h}" width="{w:.0f}" height="{h}">{b}</svg>'
png = lambda s, path, **k: cairosvg.svg2png(bytestring=s.encode(), write_to=path, **k)

# ---- brand kit (for review / other uses) ----
wd, ww = word(76, 40, 30)
kit = {
  'pdiguru-icon': svg(64, 48, icon()),
  'pdiguru-tile': svg(64, 64, f'<rect width="64" height="64" rx="14" fill="#fff"/><g transform="translate(4 9) scale(.875)">{icon()}</g>'),
  'pdiguru-horizontal': svg(76 + ww + 4, 48, icon() + wd),
  'pdiguru-horizontal-dark': svg(76 + ww + 4, 48, icon(car='#eef3ef', lens='#0f1714', g='#5cd16e', eye='#eef3ef').replace('fill="#fff"/>', 'fill="#0f1714"/>') + word(76, 40, 30, ink='#eef3ef', g='#5cd16e')[0]),
}
_, w3 = word(0, 0, 40); SW = w3 + 24
kit['pdiguru-stacked'] = svg(SW, 150, f'<g transform="translate({SW/2-48:.1f} 4) scale(1.5)">{icon()}</g>' + word((SW - w3) / 2, 122, 40)[0] + f'<text x="{SW/2:.1f}" y="144" text-anchor="middle" font-family="Segoe UI,Roboto,DejaVu Sans,sans-serif" font-size="14" fill="#55605a">Inspect with Confidence</text>')
for k, v in kit.items():
    open(f'{BRAND}/{k}.svg', 'w').write(v); png(v, f'{BRAND}/{k}.png', scale=8)

png(kit['pdiguru-horizontal'], f'{IMG}/logo-horizontal.png', scale=6)

# ---- site logo (inline, themable with CSS variables) ----
open(f'{IMG}/logo-inline.svg', 'w').write(f'<svg class="logo-svg" viewBox="0 0 {76+ww+4:.0f} 48" height="34" role="img" aria-label="PDIGURU">' + icon(car='var(--lg-car)', lens='var(--lg-lens)', g='var(--lg-green)', eye='var(--lg-eye)') + word(76, 40, 30, ink='var(--lg-car)', g='var(--lg-green)')[0] + '</svg>')

# ---- favicons / app icons ----
tile = kit['pdiguru-tile']
open(f'{IMG}/favicon.svg', 'w').write(tile)
for s, n in [(512, 'logo-512.png'), (192, 'icon-192.png'), (180, 'apple-touch-icon.png')]: png(tile, f'{IMG}/{n}', output_width=s, output_height=s)
b = io.BytesIO(); png(tile, b, output_width=64, output_height=64); Image.open(b).save(f'{IMG}/favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)])

# ---- hero / social images 1200x630 ----
GLYPH = {
 'search': '<circle cx="0" cy="0" r="34" fill="none" stroke="#fff" stroke-width="12"/><path d="M24 24l34 34" stroke="#fff" stroke-width="14" stroke-linecap="round"/>',
 'clipboard': '<rect x="-38" y="-44" width="76" height="96" rx="10" fill="#fff"/><rect x="-18" y="-54" width="36" height="20" rx="6" fill="#fff" stroke="%s" stroke-width="5"/><path d="M-22 -10l8 8 16-16M-22 22l8 8 16-16" fill="none" stroke="%s" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 -6h14M8 26h14" stroke="#c9d6cd" stroke-width="7" stroke-linecap="round"/>',
 'alert': '<path d="M0 -50L52 42H-52Z" fill="#fff" stroke="#fff" stroke-width="10" stroke-linejoin="round"/><path d="M0 -14v26" stroke="%s" stroke-width="11" stroke-linecap="round"/><circle cx="0" cy="30" r="6.5" fill="%s"/>',
 'chat': '<path d="M-52 -40h104a12 12 0 0 1 12 12v50a12 12 0 0 1-12 12H-10l-26 22v-22h-16a12 12 0 0 1-12-12v-50a12 12 0 0 1 12-12z" fill="#fff"/><path d="M-30 -14h60M-30 8h36" stroke="%s" stroke-width="8" stroke-linecap="round"/>',
 'key': '<circle cx="-26" cy="0" r="26" fill="none" stroke="#fff" stroke-width="12"/><path d="M0 0h54M38 0v20M52 0v14" stroke="#fff" stroke-width="12" stroke-linecap="round"/>',
 'wrench': '<path d="M-44 44l52-52a26 26 0 1 1 18 18L-26 62" fill="none" stroke="#fff" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/>',
 'calendar': '<rect x="-46" y="-36" width="92" height="84" rx="10" fill="#fff"/><path d="M-46 -12h92" stroke="%s" stroke-width="7"/><path d="M-24 -48v20M24 -48v20" stroke="#fff" stroke-width="9" stroke-linecap="round"/><path d="M-22 12h12M2 12h12M-22 32h12" stroke="%s" stroke-width="9" stroke-linecap="round"/>',
 'bolt': '<path d="M10 -56L-36 8h30l-12 50 50-68H2z" fill="#fff" stroke="#fff" stroke-width="6" stroke-linejoin="round"/>',
 'tag': '<path d="M-50 -44h52l50 50-52 52-50-50z" fill="#fff"/><circle cx="-26" cy="-20" r="10" fill="%s"/>',
}
def wrap(t, n): return textwrap.wrap(t, n)
def hero(title, kicker, glyph, out):
    lines = wrap(title, 20)[:4]; fs = 60 if len(lines) <= 3 else 52
    g = GLYPH[glyph].replace('%s', DEEP)
    y0 = 360 - (len(lines) - 1) * fs * 0.6
    txt = ''.join(f'<text x="70" y="{y0 + i*fs*1.2:.0f}" font-family="DejaVu Sans" font-weight="bold" font-size="{fs}" fill="{INK}">{l.replace("&","&amp;")}</text>' for i, l in enumerate(lines))
    body = f'''<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f1faf2"/><stop offset="1" stop-color="#d6efdb"/></linearGradient></defs>
<rect width="1200" height="630" fill="url(#bg)"/>
<circle cx="1010" cy="330" r="210" fill="{GREEN}" opacity=".14"/>
<g transform="translate(70 60) scale(.9)">{icon()}{word(76,40,30)[0]}</g>
<text x="70" y="{y0 - fs*1.05:.0f}" font-family="DejaVu Sans" font-weight="bold" font-size="26" letter-spacing="2" fill="{DEEP}">{kicker.upper()}</text>
{txt}
<g transform="translate(870 220) scale(4.4)">{icon()}</g>
<circle cx="1110" cy="450" r="78" fill="{DEEP}"/><g transform="translate(1110 450) scale(.9)">{g}</g>'''
    b = io.BytesIO(); png(svg(1200, 630, body), b)
    Image.open(b).convert('RGB').save(out, 'WEBP', quality=82, method=6)

HEROES = {
 'what-is-pdi': ('What is PDI? Pre-delivery inspection explained', 'Guide', 'search'),
 'how-pdi-is-done': ('How to do PDI of a new car, step by step', 'Guide', 'clipboard'),
 'common-issues': ('12 common problems found during PDI', 'Guide', 'alert'),
 'dealer-complaints': ('Problem found? Dealer, warranty and complaints', 'Guide', 'chat'),
 'used-car-checklist': ('Used car inspection checklist for India', 'Guide', 'key'),
 'third-party-mechanic': ('Is a professional PDI worth it?', 'Guide', 'wrench'),
 'checklist': ('Free interactive PDI checklist', 'Tool', 'clipboard'),
 'date-check': ('Car manufacturing date check by VIN', 'Tool', 'calendar'),
 'ev-pdi-checklist': ('EV PDI checklist for electric cars', 'Tool', 'bolt'),
 'brands': ('PDI checklist by car brand', 'By brand', 'tag'),
 'maruti-suzuki': ('Maruti Suzuki PDI checklist', 'By brand', 'tag'),
 'tata': ('Tata PDI checklist', 'By brand', 'tag'),
 'hyundai': ('Hyundai PDI checklist', 'By brand', 'tag'),
 'mahindra': ('Mahindra PDI checklist', 'By brand', 'tag'),
 'kia': ('Kia PDI checklist', 'By brand', 'tag'),
 'bike-checklist': ('Bike and scooter PDI checklist', 'Tool', 'clipboard'),
 'ebike-checklist': ('EV bike and scooter PDI checklist', 'Tool', 'bolt'),
 'pdi-report': ('Free PDI report you can send to the dealer', 'Tool', 'clipboard'),
 'dzire': ('Maruti Dzire PDI checklist', 'By model', 'clipboard'),
 'swift': ('Maruti Swift PDI checklist', 'By model', 'clipboard'),
 'brezza': ('Maruti Brezza PDI checklist', 'By model', 'clipboard'),
 'nexon': ('Tata Nexon PDI checklist', 'By model', 'clipboard'),
 'fronx': ('Maruti Fronx PDI checklist', 'By model', 'clipboard'),
 'punch': ('Tata Punch PDI checklist', 'By model', 'clipboard'),
 'creta': ('Hyundai Creta PDI checklist', 'By model', 'clipboard'),
 'scorpio-n': ('Mahindra Scorpio-N PDI checklist', 'By model', 'clipboard'),
 'new-car-insurance': ('New car insurance: dealer or online?', 'Guide', 'chat'),
 'december-old-stock': ('Buying a car in December? How to avoid old stock', 'Guide', 'calendar'),
}
for k, (t, kick, gl) in HEROES.items(): hero(t, kick, gl, f'{HERO}/{k}.webp')
# default social image
b = io.BytesIO()
png(svg(1200, 630, f'<rect width="1200" height="630" fill="#f1faf2"/><circle cx="600" cy="250" r="230" fill="{GREEN}" opacity=".12"/><g transform="translate(408 70) scale(6)">{icon()}</g>' + word((1200 - W['w']*96/778)/2, 470, 96)[0] + f'<text x="600" y="545" text-anchor="middle" font-family="DejaVu Sans" font-size="36" fill="#3d4a42">Free PDI checklist and car manufacturing date check</text>'), b)
Image.open(b).convert('RGB').save(f'{IMG}/og.png', optimize=False)
print('images done')
