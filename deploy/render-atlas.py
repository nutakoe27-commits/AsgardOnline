"""Render the home chart from the playable training realm. Requires Pillow, NumPy, SciPy and fontTools."""
import io
import json
from pathlib import Path
import subprocess

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter, map_coordinates
from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parents[1]
query = """
import {trainingRealm} from './public/league-engine.mjs';
import {ground, tile, row, col} from './public/league-map.mjs';
const world = trainingRealm(0);
const cells = Array.from({length:42}, (_,y) => Array.from({length:38}, (_,x) => ground(tile(475+x,474+y),world.seed)));
const cities = Object.values(world.cities).map(c => [c.name,col(c.k),row(c.k)]);
const roads = Object.entries(world.works).filter(([,w])=>w.road).map(([k])=>[col(+k),row(+k)]);
console.log(JSON.stringify({cells,cities,roads}));
"""
data = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", query], cwd=root))
width, height = 1080, 1200
step = 36
origin = (479.5, 480)
rng = np.random.default_rng(33)
geo = {"Ocean": -2, "Coast": -0.75, "Grassland": 0.95, "Plains": 1.3, "Forest": 1.45,
       "Desert": 1.65, "Hill": 2.25, "Mountain": 3.6}
cells = np.array(data["cells"])
y, x = np.mgrid[:height,:width].astype(float)
gx, gy = x / step + origin[0] - 475, y / (step * .89) + origin[1] - 474
def sample(field):
    return map_coordinates(field, [gy, gx], order=1, mode="nearest")
elevation = sample(gaussian_filter(np.vectorize(geo.get)(cells).astype(float), .65))
# Tight contour strokes separate shoals and higher ground like a printed survey.
levels = [-3, -1.1, -.55, -.12, .15, .65, 1.0, 1.3, 1.65, 2.1, 2.6, 5]
colors = ['#47776c','#598779','#6c9683','#82a18a','#dad7ab','#ccd1a6','#bac59a',
          '#a8ba91','#97aa84','#899e7c','#819273','#758669']
rgb = np.array([[int(c[i:i+2],16) for i in (1,3,5)] for c in colors],dtype=float)
field = rgb[np.clip(np.digitize(elevation,levels)-1,0,len(rgb)-1)]
grad = np.hypot(*np.gradient(elevation))
for level in np.arange(-1.95,3.65,.16):
    dist = abs(elevation-level) / np.maximum(.001,grad)
    field -= np.maximum(0,1-dist/1.15)[:,:,None]*19
field += rng.normal(0,2.0,(height,width,1))
im = Image.fromarray(np.uint8(np.clip(field,0,255)))
d = ImageDraw.Draw(im,'RGBA')
def point(cx,cy):
    return (round((cx-origin[0])*step),round((cy-origin[1])*step*.89))
for cx in range(480,512,4):
    px,_=point(cx,480)
    d.line((px,0,px,height), fill=(42,77,60,45),width=1)
for cy in range(480,519,4):
    _,py=point(480,cy)
    d.line((0,py,width,py), fill=(42,77,60,45),width=1)
for cy,cells_row in enumerate(cells):
    for cx,terrain in enumerate(cells_row):
        px,py=point(cx+475,cy+474)
        if terrain=='Forest':
            for _ in range(10):
                tx,ty=px+rng.integers(-15,16),py+rng.integers(-14,15)
                d.line([(tx-3,ty+3),(tx,ty-5),(tx+3,ty+3)],fill=(43,76,55,160),width=1)
                d.line([(tx,ty-2),(tx,ty+5)],fill=(43,76,55,150),width=1)
# The road between the two player cities uses the scenario's actual built segments.
road = [point(491,498), *[point(*k) for k in sorted(data['roads']) if 491<k[0]<496 and 496<=k[1]<=498], point(496,496)]
d.line(road,fill='#e4d9a8',width=7)
d.line(road,fill='#835337',width=3)
raw = io.BytesIO()
typeface = TTFont(root/'public/fonts/golos-text.woff2')
typeface.flavor = None
typeface.save(raw)
def font(size):
    return ImageFont.truetype(io.BytesIO(raw.getvalue()),size)
for name,cx,cy in data['cities']:
    px,py=point(cx,cy)
    d.ellipse((px-10,py-10,px+10,py+10),fill='#263e30',outline='#f5e8ba',width=3)
    d.ellipse((px-3,py-3,px+3,py+3),fill='#efe3ac')
    face=font(28 if name=='Хедебю' else 20)
    d.text((px+13,py-6),name,font=face,anchor='lm',fill='#213d30',stroke_width=3,stroke_fill='#d5d9b3')
for cx in range(484,509,4):
    px,_=point(cx,480)
    d.text((px+6,32),str(cx),font=font(14),fill='#476550')
for cy in range(484,516,4):
    _,py=point(480,cy)
    d.text((18,py+4),str(cy),font=font(14),fill='#476550')
im.save(root/'public/hedeby-chart.webp',quality=87,method=6)
