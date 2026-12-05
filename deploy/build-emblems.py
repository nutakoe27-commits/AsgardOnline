"""Rebuild the transparent emblem sheets. Requires Inkscape, Pillow and a checkout
of https://github.com/game-icons/icons at 82d948812bfe3f269ef8f731dcdb07b08160edc4.
Run: python3 deploy/build-emblems.py /path/to/icons
"""
import json
import math
import random
import subprocess
import sys
import tempfile
from collections import defaultdict
from pathlib import Path
from xml.etree import ElementTree as ET
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
SRC = Path(sys.argv[1])
OUT = ROOT / 'public/art'
# Metal and enamel for each period, from hammered bronze to cold electrum.
METALS = ['#f5be76','#f4d788','#e4e3d2','#ffc17c','#e3b98e','#d6ddaa','#b8e4cf','#a2d8f4','#e7c9ff']
# The starter company uses broad cuts that hold up at map scale.
# These foregrounds occupy a 0–100 square, like the finished impression.
ROLE_MARKS = {
    'asgard-axe': 'M16 86L59 15L70 21L27 93Z M55 17L61 6L76 15L72 22Q78 29 94 26Q93 53 65 60Q68 48 65 43Q61 36 50 31Z',
    'asgard-track': 'M13 66Q4 58 9 43Q14 28 23 31Q34 34 32 46L26 68Z M11 69L25 74L20 85Q17 91 10 86L6 81Z M59 38Q52 25 60 13Q69 2 79 8Q88 13 84 24L77 42Z M59 43L75 49L71 59Q65 65 56 59L54 54Z',
    'asgard-spear': 'M13 85L57 39L62 44L20 92Z M50 39L65 17L91 7L80 34L60 49Z M60 38L81 17L66 36Z',
    'asgard-chariot': 'M9 41H50L45 60H16Z M45 56L81 34L85 39L47 64Z M19 73A15 15 0 1 1 49 73A15 15 0 1 1 19 73Z M27 73A7 7 0 1 0 41 73A7 7 0 1 0 27 73Z M16 37L43 16L25 35L37 31L41 34L29 42Z',
    'asgard-bomber': 'M49 3Q54 3 55 14L56 34L91 52L91 60L56 53L55 73L69 82V88L51 84L33 88V82L47 73L46 53L10 60V52L46 34L47 14Z M21 44V35H26V42Z M32 38V29H37V35Z M65 35V29H70V38Z M76 42V35H81V44Z',
    'asgard-propeller': 'M49 40Q40 31 49 9L57 6Q67 25 54 39Z M60 48Q73 42 90 58L90 67Q70 72 57 55Z M44 58Q45 74 24 84L16 79Q17 59 39 52Z M41 48A9 9 0 1 1 59 48A9 9 0 1 1 41 48Z',
    'asgard-bow': 'M9 15Q76 21 85 88L79 82Q64 40 18 23Z M12 19L21 21L79 80L83 88Z M17 79L65 31L70 36L22 84Z M60 31L87 14L71 42L70 34Z M9 86L8 76L21 67L23 77L32 79L20 91Z',
    'asgard-camp': 'M46 7L53 5V13L77 8L74 19L54 23V32L92 80L85 85L51 44L17 85L8 80L46 32Z M49 53L30 83H73Z M45 84L51 69L60 84Z',
    'asgard-tools': 'M13 86L62 33L69 39L21 94Z M46 17Q69 7 95 38Q80 31 70 30L65 39L56 33L60 26Z M13 33L32 12L49 28L31 49Z M37 48L43 41L87 83L80 91Z'
}
# Each architecture actually changes the outline around the guild or city mark.
ROOFS = [
 'M4 40 27 24 22 18 37 23 50 12 63 23 78 18 73 24 96 40 82 39 50 22 18 39Z M13 48H19V76H13Z M81 48H87V76H81Z',
 'M5 35 50 11 95 35V40H5Z M26 31H74L50 19Z M13 45H21V78H13Z M79 45H87V78H79Z',
 'M6 25H14V31H20V22H28V35H72V22H80V31H86V25H94V46H86V80H78V40H22V80H14V45H6Z M34 32 50 11 66 32Z',
 'M5 39H17Q23 27 31 27Q35 15 48 13V7H52V13Q66 16 69 27Q81 27 83 39H95V44H5Z M12 49H19V78H12Z M81 49H88V78H81Z',
 'M6 43V30H15V17H21V33L42 22V33L65 20V32L82 23V9H90V44Z M10 48H17V77H10Z M83 48H90V77H83Z',
 'M6 38H18V30H32V22H44V13H56V22H68V30H82V38H94V44H6Z M10 49H18V78H10Z M82 49H90V78H82Z',
 'M4 41Q8 23 25 21L32 29Q40 13 51 9Q70 16 75 29L83 20Q94 31 96 41Z M9 48H17L22 76H15Z M83 48H91L85 76H78Z',
 'M5 38 22 21H39L49 9H53L65 23H82L95 37 90 44 76 32H62L51 21 42 30H26L10 45Z M9 50H15V71L22 79H14L9 74Z M91 50H85V71L78 79H86L91 74Z',
 'M3 42 19 22 35 27 50 6 65 27 81 22 97 42 77 33 55 30 50 19 45 30 23 33Z M10 50 18 45 21 71 15 77Z M90 50 82 45 79 71 85 77Z'
]
# Carriers keep the commodity recognisable while changing the way it is stored.
CARRIERS = [
 'M8 57Q20 74 45 80L25 76 15 72 26 83 50 90 74 83 85 72 75 76 55 80Q80 73 92 57L86 77 72 88 50 96 28 88 14 77Z',
 'M15 53Q0 47 5 66Q8 79 24 77L31 85 43 87 40 91H60L57 87 69 85 76 77Q94 78 95 61Q95 48 85 52L83 58Q94 54 89 66L79 71 83 61Q72 80 50 80Q28 80 17 61L21 71Q8 68 10 58L17 59Z',
 'M7 57 16 61 25 79 48 86V75H52V86L75 79 84 61 93 57 84 81 50 96 16 81Z M21 68 29 76 36 78 28 68Z M79 68 71 76 64 78 72 68Z',
 'M9 62 21 69 26 82H74L79 69 91 62 84 89H16Z M24 92H33V96H24Z M67 92H76V96H67Z',
 'M5 60H14L22 77H78L86 60H95L85 85H15Z M22 87A6 6 0 1 0 34 87Z M66 87A6 6 0 1 0 78 87Z',
 'M6 59H15V75H85V59H94V84H6Z M15 87H37V92H15Z M43 87H57V92H43Z M63 87H85V92H63Z',
 'M8 50 17 56V72L28 81H72L83 72V56L92 50V77L78 90H22L8 77Z M42 93H58V97H42Z',
 'M5 51H17V56H11V72L21 82H39V88H18L5 75Z M95 51H83V56H89V72L79 82H61V88H82L95 75Z M44 84 50 78 56 84 50 90Z',
 'M3 60 17 66 26 78 40 80 50 86 60 80 74 78 83 66 97 60 81 83 61 88 50 96 39 88 19 83Z M46 75 50 69 54 75 50 81Z'
]
runes = ['M46 90 50 84 54 90 50 96Z','M38 88 49 92 62 86 50 96Z','M40 85 46 90 50 83 54 90 60 85 56 94H44Z']

def load_catalogue():
    code = """import{emblems,unitStandards}from'./public/map-art.mjs';import{rules}from'./public/season-rules.mjs';
console.log(JSON.stringify([emblems.map(e=>({...e,colour:rules.resources[e.name]?.resourceType})),unitStandards]))"""
    return json.loads(subprocess.check_output(['node','--input-type=module','-e',code],cwd=ROOT))

def path(data,colour):
    return f'<path fill="{colour}" fill-rule="evenodd" d="{data}"/>'

def stamp(name, x, y, width, colour):
    return f'<use xlink:href="#g-{name}" fill="{colour}" transform="translate({x} {y}) scale({width/512})"/>'

def unit_fit_masks(tmp, defs, marks, standards):
    # Measure the real ink, so a long spear and a broad sail each fill a triangular
    # or pointed shield without crossing the ownership line on the map.
    graphics = [stamp(mark, 0, 0, 100, 'white') for mark in marks]
    graphics.extend(path(standard['outline'], 'white') for standard in standards)
    rows = math.ceil(len(graphics) / 16)
    svg = [f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1600" height="{rows*100}"><defs>', *defs, '</defs>']
    for i, graphic in enumerate(graphics):
        svg.append(f'<g transform="translate({i%16*100} {i//16*100})">{graphic}</g>')
    src, png = tmp/'fit.svg', tmp/'fit.png'
    src.write_text(''.join(svg)+'</svg>')
    subprocess.run(['inkscape', str(src), '--export-filename='+str(png)], check=True, capture_output=True)
    atlas = Image.open(png).convert('RGBA').getchannel('A').point(lambda alpha: 255 if alpha > 90 else 0)
    masks = []
    for i in range(len(graphics)):
        x, y = i%16*100, i//16*100
        masks.append(atlas.crop((x, y, x+100, y+100)))
    return dict(zip(marks, masks)), [mask.filter(ImageFilter.MinFilter(7)) for mask in masks[len(marks):]]

def unit_position(ink, field, standard):
    for size in range(standard['size'], 0, -1):
        x = (100 - size) // 2
        y = x + standard.get('offset', 0)
        ink_at_size = ink.resize((size, size), Image.Resampling.NEAREST)
        if not ImageChops.subtract(ink_at_size, field.crop((x, y, x+size, y+size))).getbbox():
            return x, y, size
    raise ValueError(f"Mark does not fit {standard['name']}")

def seal(entry, glyph, era, standard, inks, field):
    group, name = entry['group'], entry['name']
    metal = METALS[era]
    if group == 'resources':
        colour = {'Bonus':'#d5ee94','Strategic':'#ffc17e','Luxury':'#ffdb77'}[entry['colour']]
        return path(CARRIERS[era],metal) + stamp(glyph,15,4,70,colour)
    if group == 'buildings':
        return path(ROOFS[era],metal) + path('M10 84H90L85 90H15Z',metal) + stamp(glyph,19,29,62,'#ffe6b2')
    if group == 'improvements' or (group == 'sites' and name != 'Raider warband'):
        # Fields, quarries and settlements read first by their own silhouette.
        # A period-specific plinth echoes the architecture without enclosing the sign.
        plinth = f'<g transform="translate(0 58) scale(1 .38)">{path(ROOFS[era],metal)}</g>'
        return plinth + stamp(glyph,11,0,78,'#ffe3aa')
    if group == 'terrain':
        return stamp(glyph,9,7,82,'#e5e6b6') + path(runes[era%3],metal)
    # The sign is constant across eras. Only the outline and its metal change.
    outline = standard['outline']
    plate = f'<path d="{outline}" fill="#23343a" stroke="{metal}" stroke-width="3" stroke-linejoin="round"/>'
    # Centre by optical mass: the shield and banner sit high and the delta sits low.
    x, y, size = unit_position(inks[glyph], field, standard)
    return plate + stamp(glyph, x, y, size, '#fff0ce')

def make_terrain():
    tones = [(89,117,87),(132,136,91),(60,93,80),(106,119,102),(107,125,127),(159,140,98),(60,111,115),(47,80,101)]
    size=192
    atlas=Image.new('RGB',(4*size,4*size))
    for slot in range(16):
        biome=slot//2
        rng=random.Random(46+slot)
        base=tones[biome]
        def tone(n): return tuple(max(0,min(255,round(channel+n))) for channel in base)
        im=Image.new('RGB',(size,size))
        im.putdata([tone(4*math.sin(x/49+y/57+slot)+3*math.cos(y/35)+rng.gauss(0,1.4)) for y in range(size) for x in range(size)])
        pen=ImageDraw.Draw(im)
        for j in range(8):
            x=(j%3)*68+rng.randrange(0,40); y=(j//3)*68+rng.randrange(4,51)
            if biome==2:
                for dx,dy,h in [(-10,2,17),(5,-7,23),(15,6,15)]:
                    px=x+dx; py=y+dy
                    pen.polygon([(px,py-h),(px+7,py-4),(px+4,py-4),(px+9,py+2),(px-9,py+2),(px-4,py-4),(px-7,py-4)],fill=tone(-12))
                    pen.line([(px,py-h+2),(px-5,py-6)],fill=tone(9),width=2)
            elif biome in (3,4):
                h=14 if biome==3 else 25
                pen.line([(x-22,y+6),(x,y-h),(x+24,y+6)],fill=tone(-18),width=3)
                pen.line([(x,y-h+1),(x+1,y-h+8),(x+5,y-h+6),(x+12,y)],fill=tone(14),width=2)
            elif biome in (5,6,7):
                for dy in (0,7):
                    points=[(x+i,y+dy+3*math.sin(i/9+j)) for i in range(-21,22)]
                    pen.line(points,fill=tone(12 if dy==0 else -6),width=2)
            else:
                for dx in [-8,0,9]:
                    pen.line([(x+dx-3,y-2),(x+dx,y+3),(x+dx+4,y-6)],fill=tone(-12),width=2)
        atlas.paste(im,(slot%4*size,slot//4*size))
    atlas.save(OUT/'land.webp',quality=84)

def main():
    make_terrain()
    catalogue,standards=load_catalogue()
    choices = {}
    for line in (ROOT/'deploy/emblem-glyphs.txt').read_text().splitlines():
        group,name,icon=line.split(' | ')
        choices[group,name]=icon
    used=set(choices.values()) - ROLE_MARKS.keys()
    files={}
    for f in sorted(SRC.glob('*/*.svg')):
        if f.parent.name!='badges': files.setdefault(f.stem,f)
    missing=used-files.keys()
    if missing: raise ValueError(sorted(missing))
    defs = []
    for name, mark in ROLE_MARKS.items():
        defs.append(f'<g id="g-{name}" transform="scale(5.12)"><path fill-rule="evenodd" d="{mark}"/></g>')
    authors=defaultdict(list)
    for name in sorted(used):
        f=files[name]; node=ET.parse(f).getroot()
        # Upstream uses a black canvas and white ink. Only the foreground paths become the stamp.
        paths=[p for p in node.iter('{http://www.w3.org/2000/svg}path') if p.get('fill','').lower() in ('#fff','#ffffff','white')]
        if not paths: raise ValueError(str(f))
        shape=''.join('<path d="'+p.attrib['d']+'"/>' for p in paths)
        defs.append(f'<g id="g-{name}">{shape}</g>')
        authors[f.parent.name].append(name)
    with tempfile.TemporaryDirectory() as temp:
        tmp=Path(temp)
        marks = sorted({icon for (group, name), icon in choices.items() if group == 'units' or name == 'Raider warband'})
        inks, fields = unit_fit_masks(tmp, defs, marks, standards)
        for era, standard in enumerate(standards):
            rows=math.ceil(len(catalogue)/16)
            svg=[f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1536" height="{rows*96}" viewBox="0 0 1600 {rows*100}"><defs>',*defs,'</defs>']
            for i,entry in enumerate(catalogue):
                glyph=choices[entry['group'],entry['name']]
                svg.append(f'<g transform="translate({i%16*100} {i//16*100})">{seal(entry,glyph,era,standard,inks,fields[era])}</g>')
            src=tmp/'sheet.svg'; png=tmp/'sheet.png'
            src.write_text(''.join(svg)+'</svg>')
            subprocess.run(['inkscape',str(src),'--export-filename='+str(png)],check=True,capture_output=True)
            Image.open(png).convert('RGBA').save(OUT/f'seals-{era}.webp', lossless=True,method=5)
    credits=['Эмблемы Асгарда','Icons made by '+', '.join(sorted(authors))+'.','Source: https://github.com/game-icons/icons/tree/82d948812bfe3f269ef8f731dcdb07b08160edc4',
        'Licence: Creative Commons Attribution 3.0 Unported (except upstream CC0 assets).','https://creativecommons.org/licenses/by/3.0/',
        'Adaptations: isolated silhouettes, period-specific frames, architectural forms, colour and layout. The asgard-prefixed role marks and the nine period outlines are original to Asgard.','']
    credits+= [author+': '+', '.join(names) for author,names in sorted(authors.items())]
    (ROOT/'reference/emblem-credits.txt').write_text('\n'.join(credits)+'\n\n'+(SRC/'license.txt').read_text())

if __name__=='__main__': main()
