"""Source slots and materials for the tabletop pieces in the emblem builder."""
import math
from PIL import Image, ImageFilter

# Reading order of the original, transparent 8 × 8 miniature sheet.
PIECES = [
    'sites/Viking royal capital', 'sites/Fortified independent market town', 'sites/Hamlet at a silver mine', 'sites/Besieged walls',
    'resources/Wheat', 'resources/Iron', 'resources/Stone', 'resources/Cattle',
    'resources/Sheep', 'resources/Horses', 'resources/Fish', 'resources/Deer',
    'improvements/Farm', 'improvements/Mine', 'improvements/Fort', 'sites/Raiders camp with a bonfire',
    'resources/Bananas', 'resources/Coal', 'resources/Oil', 'resources/Aluminum',
    'resources/Uranium', 'resources/Furs', 'resources/Cotton', 'resources/Dyes',
    'resources/Gems', 'resources/Gold Ore', 'resources/Silver', 'resources/Incense',
    'resources/Ivory', 'resources/Silk', 'resources/Spices', 'resources/Wine',
    'resources/Sugar', 'resources/Marble', 'resources/Whales', 'resources/Pearls',
    'resources/Jewelry', 'resources/Porcelain', 'resources/Citrus', 'resources/Copper',
    'resources/Crab', 'resources/Salt', 'resources/Truffles', 'units/Warrior',
    'units/Worker', 'units/Archer', 'units/Scout', 'units/Settler',
    'buildings/Granary', 'buildings/Monument', 'buildings/Shrine', 'buildings/Library',
    'buildings/Barracks', 'buildings/Stable', 'buildings/Forge', 'buildings/Market',
    'buildings/Water Mill', 'improvements/Lumber mill', 'buildings/Lighthouse', 'buildings/Harbor',
    'buildings/Walls', 'improvements/Trading post', 'improvements/Fishing Boats', 'improvements/Pasture',
]

def load_pieces(source):
    pieces = {}
    with Image.open(source) as atlas:
        size = atlas.width // 8
        for i, key in enumerate(PIECES):
            x, y = i % 8 * size, i // 8 * size
            pieces[key] = atlas.crop((x, y, x + size, y + size)).convert('RGBA')
    for key, original in {
        'buildings/Palace': 'sites/Viking royal capital',
        'buildings/Longhouse': 'sites/Hamlet at a silver mine',
        'improvements/City center': 'sites/Fortified independent market town',
        'improvements/Barbarian encampment': 'sites/Raiders camp with a bonfire',
    }.items():
        pieces[key] = pieces[original]
    return pieces

def gradient(name, stops):
    bands = ''.join(f'<stop offset="{at}%" stop-color="{colour}"/>' for at, colour in stops)
    return f'<linearGradient id="{name}" x2="0.55" y2="1">{bands}</linearGradient>'

def materials(metal):
    return ''.join([
        gradient('rim', [(0,'#fff0c5'), (17,metal), (32,'#966342'), (48,'#f3d199'), (76,'#8a6048'), (100,'#45342f')]),
        gradient('steel', [(0,'#ffedc1'), (35,metal), (49,'#f5dfb1'), (52,'#ba9470'), (82,'#b59978'), (100,'#6f5748')]),
        gradient('bone', [(0,'#fff0c8'), (42,'#e8cb95'), (77,'#be9969'), (100,'#825d42')]),
        gradient('tile-wood', [(0,'#ffc27b'), (33,'#d29358'), (64,'#b67d4c'), (100,'#855438')]),
        gradient('enamel', [(0,'#57787d'), (38,'#3d6168'), (72,'#314e55'), (100,'#263b43')]),
    ])

def shield_definition(standard, mask):
    outline = standard['outline']
    def skin(scale, fill):
        return f'<path transform="translate(50 50) scale({scale}) translate(-50 -50)" d="{outline}" fill="{fill}"/>'
    # Find the edges of each period's die, including the asymmetrical ones.
    rivets = []
    for i in range(8):
        angle = i * math.pi / 4
        dx, dy = math.cos(angle), math.sin(angle)
        r = 0
        while r < 50 and mask.getpixel((round(50+r*dx), round(50+r*dy))) > 0:
            r += 1
        x, y = 50 + dx * r * .97, 50 + dy * r * .97
        rivets.append(f'<circle cx="{x:.2f}" cy="{y:.2f}" r="1.45" fill="#533d30"/><circle cx="{x-.35:.2f}" cy="{y-.45:.2f}" r=".93" fill="#f5ce8e"/>')
    grain = []
    for x in range(12, 100, 13):
        grain.append(f'<path d="M{x} 0q-3 21 0 47t0 55" stroke="#142e36" opacity=".65" stroke-width="1.5"/>')
        grain.append(f'<path d="M{x+2} 0q-3 21 0 47t0 55 M{x+6} 17q-4 16 -1 35" stroke="#a4b6a7" opacity=".28" stroke-width=".8"/>')
    return (f'<clipPath id="planks">{skin(.83,"white")}</clipPath><g id="shield">'
            f'<path d="{outline}" fill="#302925" transform="translate(0 1.4)"/>'
            + skin(.99,'url(#rim)') + skin(.865,'#463b34') + skin(.825,'url(#enamel)')
            + '<g fill="none" clip-path="url(#planks)">' + ''.join(grain) + '</g>'
            + ''.join(rivets) + '</g>')

def cast_piece(sheet, piece, slot, position):
    cell = sheet.width // 16
    x, y, width = (round(value * cell / 100) for value in position)
    relief = piece.resize((width, width), Image.Resampling.LANCZOS)
    token = Image.new('RGBA', (cell, cell))
    shadow = Image.new('RGBA', relief.size, '#201916')
    shadow.putalpha(relief.getchannel('A').filter(ImageFilter.GaussianBlur(1.6)).point(lambda a: a * .75))
    token.alpha_composite(shadow, (x + 1, y + 3))
    token.alpha_composite(relief, (x, y))
    sheet.alpha_composite(token, (slot % 16 * cell, slot // 16 * cell))
