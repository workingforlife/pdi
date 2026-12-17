#!/usr/bin/env python3
"""Builds the printable blank PDI checklists in src/downloads/ from the checklist data.
Run: python3 scripts/make-pdfs.py   (needs: pip install reportlab)"""
import json, os
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib.colors import HexColor
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import simpleSplit

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = f'{R}/src/downloads'; os.makedirs(OUT, exist_ok=True)
FD = '/usr/share/fonts/truetype/dejavu/'
pdfmetrics.registerFont(TTFont('S', FD + 'DejaVuSans.ttf')); pdfmetrics.registerFont(TTFont('SB', FD + 'DejaVuSans-Bold.ttf'))
GREEN, INK, MUTE, LINE, TINT = HexColor('#1b7f33'), HexColor('#14191a'), HexColor('#5f6964'), HexColor('#c9d8cd'), HexColor('#eaf4ec')
LOGO = f'{R}/src/assets/img/logo-horizontal.png'
car = json.load(open(f'{R}/src/data/checklist.json')); bike = json.load(open(f'{R}/src/data/checklist-bike.json'))
LABEL = {'petrol': 'Petrol', 'diesel': 'Diesel', 'cng': 'CNG', 'ev': 'EV', 'manual': 'Manual', 'at': 'Automatic', 'sunroof': 'Sunroof', 'adas': 'ADAS', 'motorcycle': 'Motorcycle', 'scooter': 'Scooter', 'electric': 'Electric', 'abs': 'ABS', 'connected': 'Bluetooth/app'}

def ev_sections():
    out = []
    for s in car['sections']:
        if s.get('only') and 'ev' not in s['only']: continue
        its = [i for i in s['items'] if not i.get('only') or 'ev' in i['only'] or set(i['only']) & {'sunroof', 'adas', 'at'}]
        out.append({**s, 'items': [{**i, 'only': None if i.get('only') and set(i['only']) <= {'ev', 'at'} or (i.get('only') and 'ev' in i['only']) else i.get('only')} for i in its], 'only': None})
    return out

def make(fname, title, subtitle, sections, url, fields):
    W, H = A4; M = 15 * mm
    c = canvas.Canvas(f'{OUT}/{fname}', pagesize=A4)
    c.setTitle(title); c.setAuthor('PDIGURU'); c.setSubject('Printable PDI checklist'); c.setKeywords('PDI checklist, pre-delivery inspection, India')
    page = [1]; y = [0]
    def head():
        c.setFillColor(TINT); c.rect(0, H - 22 * mm, W, 22 * mm, fill=1, stroke=0)
        c.drawImage(LOGO, M, H - 16.5 * mm, height=11 * mm, width=11 * mm * 1662 / 288, mask='auto', preserveAspectRatio=True)
        c.setFillColor(INK); c.setFont('SB', 14); c.drawRightString(W - M, H - 10.5 * mm, title)
        c.setFillColor(MUTE); c.setFont('S', 8.5); c.drawRightString(W - M, H - 15.5 * mm, subtitle)
        y[0] = H - 32 * mm
    def foot():
        c.setFillColor(MUTE); c.setFont('S', 7.5)
        c.drawString(M, 9 * mm, f'Interactive version with sharing and a PDF report: {url}')
        c.drawRightString(W - M, 9 * mm, f'Page {page[0]}')
    def need(h):
        if y[0] - h < 18 * mm:
            foot(); c.showPage(); page[0] += 1; head()
    head()
    # vehicle fields
    c.setFont('SB', 10.5); c.setFillColor(GREEN); c.drawString(M, y[0], 'Vehicle details'); y[0] -= 7 * mm
    colw = (W - 2 * M) / 2
    for k, f in enumerate(fields):
        x = M + (k % 2) * colw
        c.setFont('S', 7.5); c.setFillColor(MUTE); c.drawString(x, y[0], f.upper())
        c.setStrokeColor(LINE); c.line(x, y[0] - 5 * mm, x + colw - 6 * mm, y[0] - 5 * mm)
        if k % 2: y[0] -= 10 * mm
    if len(fields) % 2: y[0] -= 10 * mm
    c.setFont('S', 8.5); c.setFillColor(MUTE)
    c.drawString(M, y[0], 'Tick ✓ when OK, mark ✗ for a problem. ★ = must check. Write every problem on the delivery note before you sign.')
    y[0] -= 8 * mm
    for s in sections:
        need(16 * mm)
        c.setFillColor(GREEN); c.setFont('SB', 11)
        t = s['title'] + (f"  ({' / '.join(LABEL[o] for o in s['only'])} only)" if s.get('only') else '')
        c.drawString(M + 17 * mm, y[0], t); c.setFont('SB', 6.5); c.setFillColor(MUTE); c.drawCentredString(M + 2 * mm, y[0], 'OK'); c.drawCentredString(M + 8 * mm, y[0], '✗'); y[0] -= 2 * mm; c.setStrokeColor(LINE); c.line(M, y[0], W - M, y[0]); y[0] -= 5 * mm
        for it in s['items']:
            text = it['t'] + (f"  [{' / '.join(LABEL[o] for o in it['only'])}]" if it.get('only') else '')
            lines = simpleSplit(text, 'S', 9.5, W - 2 * M - 26 * mm)
            tips = simpleSplit(it.get('tip') or '', 'S', 7.8, W - 2 * M - 26 * mm) if it.get('tip') else []
            h = len(lines) * 4.3 * mm + len(tips) * 3.4 * mm + 2.5 * mm
            need(h)
            c.setStrokeColor(INK); c.setLineWidth(.8)
            c.rect(M, y[0] - 1.2 * mm, 4 * mm, 4 * mm); c.rect(M + 6 * mm, y[0] - 1.2 * mm, 4 * mm, 4 * mm)
            if it.get('key'): c.setFillColor(HexColor('#c27a00')); c.setFont('SB', 9); c.drawString(M + 12 * mm, y[0], '★')
            c.setFillColor(INK); c.setFont('S', 9.5)
            for k, l in enumerate(lines): c.drawString(M + 17 * mm, y[0] - k * 4.3 * mm, l)
            yy = y[0] - len(lines) * 4.3 * mm
            c.setFillColor(MUTE); c.setFont('S', 7.8)
            for k, l in enumerate(tips): c.drawString(M + 17 * mm, yy - k * 3.4 * mm + 0.6 * mm, l)
            y[0] -= h
        y[0] -= 3 * mm
    need(60 * mm)
    c.setFillColor(GREEN); c.setFont('SB', 11); c.drawString(M, y[0], 'Problems found and notes'); y[0] -= 8 * mm
    c.setStrokeColor(LINE)
    for _ in range(6): c.line(M, y[0], W - M, y[0]); y[0] -= 7 * mm
    y[0] -= 8 * mm
    c.setStrokeColor(MUTE); c.line(M, y[0], M + 75 * mm, y[0]); c.line(W - M - 75 * mm, y[0], W - M, y[0])
    c.setFont('S', 8); c.setFillColor(MUTE); c.drawString(M, y[0] - 4 * mm, 'Buyer: name, signature, date'); c.drawString(W - M - 75 * mm, y[0] - 4 * mm, 'Dealer representative: name, signature, date')
    foot(); c.save()

CAR_F = ['Make and model', 'Variant and colour', 'VIN / chassis number', 'Engine number', 'Manufacturing month', 'Odometer (km)', 'Dealer and city', 'Inspection date']
make('pdi-checklist-for-new-cars.pdf', 'PDI Checklist: New Car', 'Free printable pre-delivery inspection checklist · pdiguru.in', car['sections'], 'pdiguru.in/pdi-checklist-for-cars-in-india/', CAR_F)
make('ev-pdi-checklist.pdf', 'PDI Checklist: Electric Car', 'Free printable EV pre-delivery inspection checklist · pdiguru.in', ev_sections(), 'pdiguru.in/ev-pdi-checklist/', [f.replace('Engine number', 'Motor number') for f in CAR_F])
make('two-wheeler-pdi-checklist.pdf', 'PDI Checklist: Bike / Scooter', 'Free printable two-wheeler pre-delivery inspection checklist · pdiguru.in', bike['sections'], 'pdiguru.in/two-wheeler-pdi-checklist/', ['Make and model', 'Variant and colour', 'Chassis number', 'Engine / motor number', 'Manufacturing month', 'Odometer (km)', 'Dealer and city', 'Inspection date'])
eb = [{**sec, 'only': None, 'items': [i for i in sec['items'] if not i.get('only') or 'petrol' not in i['only']]} for sec in bike['sections'] if not sec.get('only') or 'electric' in sec['only']]
for sec in eb:
    for i in sec['items']:
        if i.get('only') == ['electric']: i['only'] = None
make('ev-bike-pdi-checklist.pdf', 'PDI Checklist: Electric Bike / Scooter', 'Free printable EV two-wheeler pre-delivery inspection checklist · pdiguru.in', eb, 'pdiguru.in/ev-bike-pdi-checklist/', ['Make and model', 'Variant and colour', 'Chassis number', 'Motor number', 'Battery serial number', 'Manufacturing month', 'Odometer (km)', 'Dealer and city', 'Inspection date'])
print('pdfs done', os.listdir(OUT))
