"""Rebuild the manuscript atlas. Requires Python, Pillow, CairoSVG, fontTools and Node.
Pass the pinned game-icons checkout listed in reference/emblem-credits.txt.
"""
from io import BytesIO
import json
from pathlib import Path
import runpy
import subprocess
import sys
from xml.etree import ElementTree as ET

import cairosvg
from fontTools.pens.boundsPen import BoundsPen
from fontTools.svgLib.path import parse_path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public/art'
NAVY, SEA, REED, PAGE, GOLD = '#193b4a', '#548780', '#bac99c', '#f7eedc', '#c4a366'
SIZE = 112


def path(d, fill, edge=NAVY, width=2.8):
    return f'<path d="{d}" fill="{fill}" fill-rule="evenodd" stroke="{edge}" stroke-width="{width}" stroke-linejoin="round" stroke-linecap="round"/>'


def ribbon(d, color, width=7):
    return path(d, 'none', NAVY, width + 3) + path(d, 'none', color, width)


def disk(x, y, r, color):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{color}"/>'


# Original figures drawn for the starting company. The raven's folded wing and
# the broken band on the axe cross over their own tails like the border braid.
raven = (path('M9 85Q25 65 29 44Q31 31 49 33Q59 33 65 24Q72 10 84 17L85 22L97 27L85 30Q83 40 77 43Q71 60 51 66L26 86L35 67Z', SEA)
         + ribbon('M21 76Q44 41 59 40Q75 39 61 49Q47 64 42 57Q41 52 48 44', REED, 5)
         + ribbon('M46 59L67 41', SEA, 4) + path('M53 67L51 78L43 82M62 64L61 75L68 77', 'none', NAVY, 3.5)
         + disk(78, 22, 2.2, PAGE))
axe = (ribbon('M22 87L66 13', GOLD, 8)
       + path('M48 20Q64 29 80 21Q78 33 90 38Q82 59 64 62Q67 49 57 43L46 37Z', SEA)
       + ribbon('M54 26Q71 50 82 36', REED, 5) + ribbon('M58 25L71 43', SEA, 4))
tent = (path('M10 80L45 28L50 20L88 78L86 83L12 83Z', REED)
        + path('M46 41L32 78L64 78Z', NAVY)
        + ribbon('M12 82L50 24L87 81', SEA, 6)
        + path('M51 9V30M52 11L76 9L68 19L52 21Z', GOLD, NAVY, 3))
ship = (path('M7 56L17 58Q22 75 58 70Q79 67 86 53L88 45Q96 44 95 53Q94 59 90 58Q83 82 55 86Q24 91 7 62Z', SEA)
        + path('M51 13V70M48 17Q30 21 24 31L24 57Q33 49 48 49Z', REED)
        + path('M54 17Q68 15 77 20L82 47Q67 40 54 46Z', PAGE)
        + ribbon('M23 70Q35 84 49 74T76 70', GOLD, 3.7))
bow = (ribbon('M22 12Q76 18 82 77L75 86', REED, 7)
       + path('M22 12L27 64L75 86M21 79L80 25', 'none', NAVY, 3)
       + path('M72 25L90 16L84 34L79 29Z', SEA))
hammer = (ribbon('M19 85L66 31', GOLD, 9)
          + path('M40 23L52 10Q69 13 83 28L88 43L78 51L63 37L56 42Z', SEA)
          + ribbon('M48 20L70 40M56 16L76 34', REED, 3.2))
originals = {'Scout': raven, 'Warrior': axe, 'Settler': tent, 'Archer': bow, 'Worker': hammer, 'Trireme': ship}


def raster(body, size=SIZE):
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 100 100">{body}</svg>'
    return Image.open(BytesIO(cairosvg.svg2png(bytestring=svg.encode()))).convert('RGBA')


def read_sources():
    src = Path(sys.argv[1])
    sys.dont_write_bytecode = True
    legacy = runpy.run_path(str(ROOT / 'deploy/build-emblems.py'))
    catalogue, eras, units = legacy['load_catalogue']()
    shapes = json.loads(subprocess.check_output(['node', '--input-type=module', '-e',
        "import {schematicMarks as m} from './public/schematic-marks.mjs';console.log(JSON.stringify(m))"], cwd=ROOT))
    files = {}
    for file in sorted(src.glob('*/*.svg')):
        if file.parent.name != 'badges':
            files.setdefault(file.stem, file)
    marks = {}
    for line in (ROOT / 'deploy/emblem-glyphs.txt').read_text().splitlines():
        group, name, key = line.split(' | ')
        if group != 'buildings':
            d = shapes[group][name]
            marks[group, name] = (d, 'translate(50 50) scale(1.03) translate(-48 -48)')
            continue
        d = legacy['ROLE_MARKS'].get(key)
        if not d:
            tree = ET.parse(files[key])
            d = ' '.join(n.attrib['d'] for n in tree.iter('{http://www.w3.org/2000/svg}path')
                         if n.get('fill', '').lower() in ('#fff', '#ffffff', 'white'))
        bounds = BoundsPen(None)
        parse_path(d, bounds)
        x0, y0, x1, y1 = bounds.bounds
        scale = 77 / max(x1 - x0, y1 - y0)
        marks[group, name] = (d, f'translate(50 50) scale({scale}) translate({-(x0+x1)/2} {-(y0+y1)/2})')
    return catalogue, eras, units, marks


def figure(group, name, mark):
    if group == 'units' and name in originals:
        return raster(originals[name])
    d, transform = mark
    color = {'units': SEA, 'sites': SEA, 'resources': GOLD, 'buildings': SEA}.get(group, REED)
    silhouette = f'<g transform="{transform}"><path fill-rule="evenodd" d="{d}"/></g>'
    solid = f'<g fill="{color}">{silhouette}</g>'
    # Two narrow woven ribbons are printed through a stencil. The silhouette stays
    # unique to the subject and still reads when the stamp is reduced to 18px.
    body = (f'<defs><clipPath id="cut">{silhouette}</clipPath></defs>'
            f'<g stroke="{NAVY}" stroke-width="2.8" stroke-linejoin="round" transform="{transform}">'
            f'<path d="{d}" fill="{color}" fill-rule="evenodd" vector-effect="non-scaling-stroke"/></g>'
            + solid + '<g clip-path="url(#cut)">'
            + ribbon('M1 83Q33 30 55 56T99 19', REED, 5)
            + ribbon('M0 49Q27 81 53 53T103 32', SEA, 5)
            + ribbon('M27 58Q36 49 43 50', REED, 5) + '</g>')
    return raster(body)


def sheet(name, entries, images, cols=16, size=SIZE):
    atlas = Image.new('RGBA', (cols*size, ((len(entries)+cols-1)//cols)*size))
    for n, item in enumerate(entries):
        atlas.alpha_composite(images(item), ((n % cols)*size, (n//cols)*size))
    atlas.save(OUT / (name+'.webp'), 'WEBP', quality=94, method=5)



def navigation():
    book = (path('M7 23Q29 15 49 29Q68 15 93 23V76Q69 69 49 84Q29 70 7 76Z', REED)
            + path('M49 29V80M15 35Q31 32 41 39M59 40Q70 32 84 34M16 45Q29 42 39 48', 'none', NAVY, 2.8))
    crown = (path('M10 28L32 46L49 16L66 46L89 28L78 72H23Z', GOLD)
             + ribbon('M23 70Q51 56 77 70M25 79H75', REED, 5))
    hall = (path('M12 48L49 14L89 48L81 55L50 29L20 55Z', SEA)
            + path('M24 55L50 35L76 56V81H59V60H44V81H24Z', REED)
            + ribbon('M13 46L8 37M85 47L91 36', GOLD, 4))
    chest = (path('M12 41Q14 23 30 23H71Q85 24 88 41V74L80 80H18L12 74Z', SEA)
             + ribbon('M14 47H86M29 25L27 76M72 25L75 76', REED, 4.5)
             + path('M44 44H57V59L51 64L44 59Z', GOLD))
    strip = Image.new('RGBA', (480,96))
    for i, body in enumerate([book, ship, crown, hall, chest]):
        strip.alpha_composite(raster(body, 96), (i*96, 0))
    strip.save(ROOT/'public/menu-seals.webp', lossless=True)


def cartography():
    # Paint the eight pairs read by landSlot. Closed shapes stay inside the hex
    # centre; small open strokes repeat without a seam on plains and water.
    colors = ['#d3d5a5', '#e3d3a7', '#b9c9a5', '#d2bd9f',
              '#d4cfc0', '#e8d1a6', '#b8d5ca', '#83afac']
    grass = path('M17 39l3 2 3-6M52 62l2 3 5-7M77 26l3 2 4-5', 'none', '#849478', .9)
    field = path('M18 53l6-1m30-30 6-1m5 56 7-1M31 34l2-3', 'none', '#a59774', .9)
    pine = (path('M0 0L-6 13L-3 12L-9 22L-5 21L-12 30Q-3 28 0 31Q6 28 11 29L5 20L8 21L3 12L5 12Z', '#739783', '#4b6d64', 1.1)
            + path('M0 8V34M0 22L5 25', 'none', '#45665d', 1))
    forest = ''.join(f'<g transform="translate({x} {y}) scale({k})">{pine}</g>'
                     for x,y,k in [(36,25,.75),(58,17,.92),(69,39,.63),(40,39,.86),(23,46,.55)])
    hill = (path('M13 68Q22 60 35 40Q43 30 55 48Q62 43 68 45Q79 55 88 60', 'none', '#7a7866', 1.7)
            + path('M26 61L39 48M34 59L44 46M56 59L66 48M59 63L71 51', 'none', '#958c75', 1))
    peaks = (path('M9 68L32 36L40 42L54 17L70 45L76 38L93 65', '#e9e3ce', '#5e746e', 1.8)
             + path('M54 19L50 42L55 38L62 46L60 35L69 45M32 37l-4 14 6-4 5 3', REED, '#728179', 1)
             + path('M39 59L48 46M42 63L53 47M45 66L56 52M66 59L72 50M25 57L29 52', 'none', '#889486', 1))
    dune = path('M12 61Q33 40 56 53T94 54M27 67Q46 53 60 59', 'none', '#ae9770', 1.2)
    sea = path('M9 38q6 4 12 0t13 0M51 61q8 4 15 0t13 0M68 20q4 2 9 0', 'none', '#548b8a', 1.3)
    deep = path('M6 57q7-5 14 0t14 0M47 29q7-5 14 0t14 0M63 75q5-4 11 0', 'none', '#427678', 1.5)
    atlas = Image.new('RGBA', (4*224,4*224))
    for i, strokes in enumerate([grass, field, forest, hill, peaks, dune, sea, deep]):
        for variant in range(2):
            transformed = strokes if variant == 0 else f'<g transform="translate(101 5) scale(-.96 .94)">{strokes}</g>'
            body = f'<rect width="100" height="100" fill="{colors[i]}"/>' + transformed
            pos = i*2 + variant
            atlas.alpha_composite(raster(body, 224), (pos%4*224,pos//4*224))
    atlas.convert('RGB').save(OUT/'land.webp', quality=94, method=5)
    bases = [raster(path('M17 67Q50 78 83 64M27 72Q53 80 75 71', 'none', color, 2.0))
             for color in ['#998469','#a69b78','#818a81','#8f9b72','#b19874','#669696']]
    sheet('piece-bases', list(range(6)), lambda i: bases[i], cols=3)

def main():
    navigation()
    cartography()
    catalogue, eras, units, marks = read_sources()
    art = {key: figure(*key, mark) for key, mark in marks.items()}
    def lookup(entry):
        return art[entry['group'], entry['name']]
    sheet('unit-pieces', units, lookup)
    for i, era in enumerate(eras):
        outline = era['outline']
        frame = raster(path(outline, PAGE, NAVY, 2.7)
            + '<g transform="translate(50 50) scale(.91) translate(-50 -50)">'
            + path(outline, 'none', SEA, 1.7) + '</g>')
        def seal(entry):
            img = lookup(entry)
            if entry['group'] != 'units' and entry['name'] != 'Raider warband':
                return img
            dest = frame.copy()
            size = round(SIZE * era['size'] / 86)
            top = (SIZE-size)//2 + round(era.get('offset', 0) * SIZE/100)
            dest.alpha_composite(img.resize((size, size), Image.Resampling.LANCZOS), ((SIZE-size)//2, top))
            return dest
        sheet(f'seals-{i}', catalogue, seal)
    print(f'{len(units)} field figures, {len(catalogue)} emblems, {len(eras)} eras')


if __name__ == '__main__':
    main()
