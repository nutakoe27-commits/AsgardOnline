"""Import numeric rules and names from a local pinned upstream checkout, without artwork."""
import json
import re
import subprocess
import sys
from pathlib import Path

revision = "26e324305685ef7eb742e82354d2bb214c7f151d"
repo = Path(sys.argv[1])
assert subprocess.check_output(["git", "-C", repo, "rev-parse", "HEAD"], text=True).strip() == revision
base = "android/assets/jsons/"
def source(path):
    return subprocess.check_output(["git", "-C", repo, "show", "HEAD:"+base+path]).decode("utf-8-sig")
def load(name):
    raw = source("Civ V - Gods & Kings/"+name+".json")
    # Preserve quoted strings while removing JSON comments and trailing commas.
    tokens = re.findall(r'"(?:\\.|[^"\\])*"|//[^\n]*|/\*[\s\S]*?\*/|[^"/]+|.', raw)
    raw = ''.join(t for t in tokens if not t.startswith(('//','/*')))
    raw = re.sub(r'("(?:\\.|[^"\\])*")|,(\s*[}\]])',lambda m:m[1] if m[1] else m[2],raw)
    return json.loads(raw)
tr = dict(line.split(" = ",1) for line in source("translations/Russian.properties").splitlines() if " = " in line)
omit = {"quote","attackSound","citySound","civilopediaText","color","outerColor","innerColor","RGB","shortcutKey","iconRGB","priorities"}
def clean(d):
    return {**{k:v for k,v in d.items() if k not in omit}, "ru": tr.get(d["name"],d["name"])}
tech={}
for col in load("Techs"):
    for t in col["techs"]:
        tech[t["name"]] = {**clean(t),"cost":t.get("cost",col["techCost"]),"era":col["era"],"column":col["columnNumber"],"buildingCost":col["buildingCost"],"wonderCost":col["wonderCost"]}
out={"tech":tech}
for field,filename in {"buildings":"Buildings","units":"Units","types":"UnitTypes","improvements":"TileImprovements","resources":"TileResources","promotions":"UnitPromotions","beliefs":"Beliefs","specialists":"Specialists","quests":"Quests","terrain":"Terrains"}.items():
    out[field]={d["name"]:clean(d) for d in load(filename)}
for k,b in out["buildings"].items():
    t=tech.get(b.get("requiredTech"),{})
    b.setdefault("cost", t.get("wonderCost" if b.get("isWonder") or b.get("isNationalWonder") else "buildingCost",40))
out["policies"]={}
for branch in load("Policies"):
    b=clean(branch); policies=b.pop("policies");out["policies"][b["name"]]={**b,"branch":b["name"]}
    for p in policies:out["policies"][p["name"]]={**clean(p),"branch":b["name"],"era":b['era']}
out["eras"]={v["name"]:tr.get(v["name"],v["name"]) for v in load('Eras')}
out['nations']={v['name']:{k:v[k] for k in ['name','uniqueName','uniques','cityStateType'] if k in v}|{'ru':tr.get(v['name'],v['name'])} for v in load('Nations')}
target=Path(__file__).resolve().parents[1]/'public'/'season-rules.mjs'
# Ruleset text uses positional arguments such as "[Shrine]" where the translation
# table uses typed placeholders such as "[buildingFilter]". Resolve whole nested
# arguments first so filters containing a second pair of brackets stay intact.
def parts(value):
    result, begin, depth = [], None, 0
    for index, char in enumerate(value):
        if char == "[":
            if depth == 0:
                begin = index
            depth += 1
        elif char == "]" and depth:
            depth -= 1
            if depth == 0:
                result.append((begin, index + 1, value[begin+1:index]))
    return result

def signature(value):
    for start, end, _ in reversed(parts(value)):
        value = value[:start] + "[]" + value[end:]
    return value

templates = {signature(key): (key, value) for key, value in tr.items() if "[" in key}

def argument(value):
    if value in tr and tr[value]:
        return tr[value]
    stats = {"Food":"пищи", "Production":"производства", "Gold":"золота",
             "Science":"науки", "Culture":"культуры", "Faith":"веры", "Happiness":"счастья"}
    if re.fullmatch(r"[+−\-\d ,]+(?:Food|Production|Gold|Science|Culture|Faith|Happiness)(?:, [^,]+)*", value):
        return re.sub(r"Food|Production|Gold|Science|Culture|Faith|Happiness", lambda m: stats[m[0]], value)
    return value

def translate(rule):
    if tr.get(rule):
        return tr[rule]
    model = templates.get(signature(rule))
    if not model or not model[1]:
        return None
    keys = [key for _, _, key in parts(model[0])]
    values = [argument(val) for _, _, val in parts(rule)]
    mapped = dict(zip(keys, values))
    return re.sub(r"\[([^\[\]]+)\]", lambda m: mapped.get(m[1], m[1]), model[1])

def description(rule):
    if any(x in rule for x in ("AI decisions","weight to","Get the leader title","Suppress warning","Hidden ")):
        return None
    base, *conditions = rule.split(" <")
    translated = translate(base)
    if not translated:
        return None
    limitations = [translate(c.rstrip(">")) for c in conditions]
    if any(v is None for v in limitations):
        return None
    return " · ".join([translated, *limitations])

for group in ("tech", "buildings", "units", "improvements", "promotions", "policies", "beliefs", "nations"):
    for item in out[group].values():
        notes = [note for rule in item.get("uniques", []) if (note := description(rule))]
        if notes:
            item["notes"] = notes

target.write_text('// Rules and translations adapted under MPL-2.0. Source and contributors: reference/NOTICE.txt.\nexport const rules = '+json.dumps(out,ensure_ascii=False,indent=1)+';\n')
