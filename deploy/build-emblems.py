"""Rebuild the transparent emblem sheets. Requires Inkscape, Pillow and a checkout
of https://github.com/game-icons/icons at 82d948812bfe3f269ef8f731dcdb07b08160edc4.
Run: python3 deploy/build-emblems.py /path/to/icons
For the flat map marks only, append --schematic (requires fontTools).
"""
import json
import math
import subprocess
import sys
import tempfile
from collections import defaultdict
from pathlib import Path
from xml.etree import ElementTree as ET
from PIL import Image, ImageChops, ImageFilter
from tabletop import cast_piece, load_pieces, materials, shield_definition

ROOT = Path(__file__).resolve().parents[1]
SRC = Path(sys.argv[1])
OUT = ROOT / 'public/art'
# The starter company uses broad cuts that hold up at map scale.
# These foregrounds occupy a 0–100 square, like the finished impression.
ROLE_MARKS = {
    'asgard-axe': 'M16 86L59 15L70 21L27 93Z M55 17L61 6L76 15L72 22Q78 29 94 26Q93 53 65 60Q68 48 65 43Q61 36 50 31Z',
    'asgard-track': 'M13 66Q4 58 9 43Q14 28 23 31Q34 34 32 46L26 68Z M11 69L25 74L20 85Q17 91 10 86L6 81Z M59 38Q52 25 60 13Q69 2 79 8Q88 13 84 24L77 42Z M59 43L75 49L71 59Q65 65 56 59L54 54Z',
    'asgard-spear': 'M13 85L57 39L62 44L20 92Z M50 39L65 17L91 7L80 34L60 49Z M60 38L81 17L66 36Z',
    'asgard-chariot': 'M9 41H50L45 60H16Z M45 56L81 34L85 39L47 64Z M19 73A15 15 0 1 1 49 73A15 15 0 1 1 19 73Z M27 73A7 7 0 1 0 41 73A7 7 0 1 0 27 73Z M16 37L43 16L25 35L37 31L41 34L29 42Z',
    'asgard-bomber': 'M49 3Q54 3 55 14L56 34L91 52L91 60L56 53L55 73L69 82V88L51 84L33 88V82L47 73L46 53L10 60V52L46 34L47 14Z M21 44V35H26V42Z M32 38V29H37V35Z M65 35V29H70V38Z M76 42V35H81V44Z',
    'asgard-propeller': 'M49 40Q40 31 49 9L57 6Q67 25 54 39Z M60 48Q73 42 90 58L90 67Q70 72 57 55Z M44 58Q45 74 24 84L16 79Q17 59 39 52Z M41 48A9 9 0 1 1 59 48A9 9 0 1 1 41 48Z',
    'asgard-bow': 'M44 8Q73 21 78 43L69 43Q66 30 50 19L21 49H69V42L95 51L69 61V54H21L50 82Q68 68 70 58H79Q71 80 43 93L41 87L12 53L12 47L41 14Z',
    'asgard-camp': 'M46 7L53 5V13L77 8L74 19L54 23V32L92 80L85 85L51 44L17 85L8 80L46 32Z M49 53L30 83H73Z M45 84L51 69L60 84Z',
    'asgard-tools': 'M13 86L62 33L69 39L21 94Z M46 17Q69 7 95 38Q80 31 70 30L65 39L56 33L60 26Z M13 33L32 12L49 28L31 49Z M37 48L43 41L87 83L80 91Z'
}
# Broad negative space lets the same stamp read on the map and in the encyclopaedia.
ROLE_MARKS.update({
    'asgard-tools': 'M18 82L52 43L60 50L27 91Z M32 31L51 11L78 32L86 46L76 55L60 45L53 50Z',
    'asgard-camp': 'M48 9H55V17L73 14L69 26H55V33L91 78V84H9V78L48 32Z M50 52L32 76H67Z',
    'asgard-hall': 'M6 43L15 39L11 27L24 33L50 12L76 33L89 27L85 39L94 43L87 50L50 26L13 50Z M21 51L50 32L79 51V84H60V59H42V84H21Z',
    'asgard-gate': 'M14 23H25V33H34V23H45V42H55V23H66V33H75V23H86V80H62V66Q62 52 50 52Q38 52 38 66V80H14Z',
    'asgard-hut': 'M7 51L48 19H54L93 51L84 60L51 34L16 60Z M21 61L51 40L79 61V81H58V62H44V81H21Z',
    'asgard-beacon': 'M24 59Q17 42 42 23Q40 35 47 37Q56 25 52 11Q78 30 73 47Q84 41 83 36Q88 66 59 69Q69 56 55 44Q56 54 43 61Q38 66 40 70Q29 69 24 59Z M17 84L80 68L84 75L19 92Z M19 71L39 76L25 80L16 77Z M64 82L81 86L79 92L51 85Z',
    'asgard-watch': 'M16 24H30V36H41V24H55V36H65V24H81V46L74 51V83H57V64H43V83H25V51L16 46Z M60 16L70 5L75 9L67 20Z',
    'asgard-ox': 'M33 30Q16 36 9 13Q4 34 18 43L31 46L35 61L40 80Q50 90 60 80L65 61L69 46L82 43Q96 34 91 13Q84 36 67 30Q50 24 33 30Z M33 46L43 48L44 55L36 52Z M67 46L57 48L56 55L64 52Z M44 72H48V76H44Z M52 72H56V76H52Z',
    'asgard-ear': 'M29 88L46 58Q28 58 22 39Q42 39 48 51L52 43Q34 41 31 23Q48 23 55 37L59 29Q56 14 74 5Q78 24 65 34L61 43Q70 35 86 36Q81 53 56 55L51 64Q65 55 79 58Q73 75 44 75L36 91Z',
    'asgard-fish': 'M12 49L4 32L26 39Q52 12 80 33Q91 41 97 51Q86 66 63 70Q44 76 26 61L5 72Z M74 46A4 4 0 1 0 82 46A4 4 0 1 0 74 46Z',
    'asgard-ingot': 'M11 62L28 40L72 29L88 40L43 55Z M11 67L42 61L47 71L85 59L91 44L93 61L49 83L13 77Z',
    'asgard-crystal': 'M6 38L28 18H71L94 38L50 87Z M22 39L45 68L36 42Z M43 39L50 63L59 39Z M63 41L55 68L79 39Z',
    'asgard-pick': 'M17 83L56 36L63 42L25 92Z M20 25Q63 4 87 46L92 62Q76 43 64 38L59 44L50 37L54 30Q37 25 20 28Z',
    'asgard-farm': 'M12 79Q42 50 87 52L89 59Q48 59 26 86H12Z M45 86Q58 66 90 64V71Q66 75 60 86Z M29 63L31 44Q15 42 14 27Q30 27 35 40Q38 23 56 21Q52 41 38 45L36 59Z',
    'asgard-amber': 'M9 65L17 44L43 31L59 45L53 68L28 75Z M52 26L67 15L86 24L90 41L67 49L63 37Z M61 63L76 53L92 61L85 77L68 81L56 75Z',
    'asgard-roof': 'M8 48L49 14H55L92 48L84 57L51 29L17 57Z M24 56L52 36L77 56V81H57V61H43V81H24Z'
})
def load_catalogue():
    code = """import{emblems,unitStandards,mapUnits}from'./public/map-art.mjs';
console.log(JSON.stringify([emblems,unitStandards,mapUnits]))"""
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

def cast_glyph(glyph, x, y, size, face):
    # The lower layers form a short cast edge. Keep the original negative spaces open.
    return (stamp(glyph, x + 1.5, y + 3, size, '#332a27')
            + stamp(glyph, x, y + 1.6, size, '#76523c')
            + stamp(glyph, x - .7, y - .9, size, '#f3d5a4')
            + stamp(glyph, x, y, size, 'url(#' + face + ')'))

def seal(entry, glyph, piece, standard, inks, field):
    group, name = entry['group'], entry['name']
    if group == 'units' or name == 'Raider warband':
        plate = '<use xlink:href="#shield"/>'
        if piece is not None:
            mask = piece.getchannel('A').resize((100, 100)).point(lambda a: 255 if a > 90 else 0)
            return plate, unit_position(mask, field, standard)
        x, y, size = unit_position(inks[glyph], field, standard)
        return plate + cast_glyph(glyph, x, y, size, 'steel'), None
    if piece is not None:
        return '', (2, 0, 96)
    face = 'tile-wood' if group == 'buildings' else 'bone'
    return cast_glyph(glyph, 5, 3, 90, face), None

def write_sheet(tmp, filename, entries, defs, finish, choices, pieces, render):
    rows = math.ceil(len(entries) / 16)
    svg = [f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1536" height="{rows*96}" viewBox="0 0 1600 {rows*100}"><defs>', *defs, finish, '</defs>']
    overlays = []
    for slot, entry in enumerate(entries):
        group, name = entry['group'], entry['name']
        piece = pieces.get(group + '/' + name)
        drawing, position = render(entry, choices[group, name], piece)
        svg.append(f'<g transform="translate({slot%16*100} {slot//16*100})">{drawing}</g>')
        if position is not None:
            overlays.append((piece, slot, position))
    src, png = tmp/'sheet.svg', tmp/'sheet.png'
    src.write_text(''.join(svg) + '</svg>')
    subprocess.run(['inkscape', str(src), '--export-filename='+str(png)], check=True, capture_output=True)
    sheet = Image.open(png).convert('RGBA')
    for piece, slot, position in overlays:
        cast_piece(sheet, piece, slot, position)
    sheet.save(OUT/filename, quality=91, alpha_quality=100, method=6)

def loose_piece(entry, glyph, piece):
    if piece is not None:
        return '', (3, 1, 94)
    return cast_glyph(glyph, 3, 1, 94, 'steel'), None

def write_schematic(choices, foregrounds):
    from fontTools.pens.boundsPen import BoundsPen
    from fontTools.pens.svgPathPen import SVGPathPen
    from fontTools.pens.transformPen import TransformPen
    from fontTools.svgLib.path import parse_path

    # Drop unused margins so a longboat and a hammer read at the same map scale.
    catalogue = defaultdict(dict)
    for (group, name), icon in choices.items():
        if group == 'buildings':  # City projects live in the city screen.
            continue
        shape = foregrounds[icon]
        bounds = BoundsPen(None)
        parse_path(shape, bounds)
        x0, y0, x1, y1 = bounds.bounds
        scale = 76 / max(x1 - x0, y1 - y0)
        pen = SVGPathPen(None, ntos=lambda n: str(round(n)))
        transform = (scale, 0, 0, scale, 48 - scale*(x0+x1)/2, 48 - scale*(y0+y1)/2)
        parse_path(shape, TransformPen(pen, transform))
        catalogue[group][name] = pen.getCommands()

    content = json.dumps(catalogue, ensure_ascii=False, indent=2)
    (ROOT/'public/schematic-marks.mjs').write_text(
        '// Generated by deploy/build-emblems.py --schematic. Credits in reference/emblem-credits.txt.\n'
        + 'export const schematicMarks = ' + content + ';\n')

def main():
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
    foregrounds = dict(ROLE_MARKS)
    for name, mark in ROLE_MARKS.items():
        defs.append(f'<g id="g-{name}" transform="scale(5.12)"><path fill-rule="evenodd" d="{mark}"/></g>')
    authors=defaultdict(list)
    for name in sorted(used):
        f=files[name]; node=ET.parse(f).getroot()
        # Upstream uses a black canvas and white ink. Only the foreground paths become the stamp.
        paths=[p for p in node.iter('{http://www.w3.org/2000/svg}path') if p.get('fill','').lower() in ('#fff','#ffffff','white')]
        if not paths: raise ValueError(str(f))
        foregrounds[name] = ' '.join(p.attrib['d'] for p in paths)
        shape=''.join('<path d="'+p.attrib['d']+'"/>' for p in paths)
        defs.append(f'<g id="g-{name}">{shape}</g>')
        authors[f.parent.name].append(name)
    if '--schematic' in sys.argv:
        # Raiders and the recruitable Marauder share a painted stamp. Give the
        # independent band its own crossed blades on the tactical map.
        choices['sites', 'Raider warband'] = 'asgard-band'
        foregrounds['asgard-band'] = (
            'M16 20L23 14L84 77L77 84Z M12 11L26 7L42 25L28 36'
            'Q17 31 12 20L18 23Z M77 14L84 20L23 84L16 77Z '
            'M88 11L82 23L88 20Q83 31 72 36L58 25L74 7Z'
        )
        choices['sites', 'Ford'] = 'asgard-ford'
        foregrounds['asgard-ford'] = (
            'M5 45L17 37V24H24V33Q50 19 76 33V24H83V38L95 45V54Q50 25 5 54Z '
            'M15 55L24 51V68H15Z M76 51L85 55V68H76Z '
            'M4 76Q17 65 30 74T57 74T84 74L95 73V81Q87 87 76 82T50 82T23 82Q13 77 4 84Z'
        )
        write_schematic(choices, foregrounds)
        return
    catalogue, standards, units = load_catalogue()
    pieces = load_pieces(ROOT/'deploy/tabletop-pieces.webp')
    with tempfile.TemporaryDirectory() as temp:
        tmp=Path(temp)
        write_sheet(tmp, 'unit-pieces.webp', units, defs, materials(standards[0]['metal']), choices, pieces, loose_piece)
        marks = sorted({icon for (group, name), icon in choices.items() if group == 'units' or name == 'Raider warband'})
        inks, fields = unit_fit_masks(tmp, defs, marks, standards)
        for era, standard in enumerate(standards):
            finish = materials(standard['metal']) + shield_definition(standard, fields[era])
            write_sheet(tmp, f'seals-{era}.webp', catalogue, defs, finish, choices, pieces,
                        lambda entry, glyph, piece: seal(entry, glyph, piece, standard, inks, fields[era]))
    credits=['Эмблемы Асгарда','Icons made by '+', '.join(sorted(authors))+'.','Source: https://github.com/game-icons/icons/tree/82d948812bfe3f269ef8f731dcdb07b08160edc4',
        'Licence: Creative Commons Attribution 3.0 Unported (except upstream CC0 assets).','https://creativecommons.org/licenses/by/3.0/',
        'Adaptations: cast reliefs, period shields, flat map silhouettes and layout. The tabletop miniatures, asgard-prefixed marks and nine period outlines are original to Asgard.','']
    credits+= [author+': '+', '.join(names) for author,names in sorted(authors.items())]
    (ROOT/'reference/emblem-credits.txt').write_text('\n'.join(credits)+'\n\n'+(SRC/'license.txt').read_text())

if __name__=='__main__': main()
