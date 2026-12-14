"""Profile the old training atlas or the genuine Midgard pilot (--midgard)."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
from playwright.sync_api import sync_playwright


BENCH = """async c => {
  const x = c.x, y = c.y, zoom = c.z;
  const cpu = [], frame = [];
  let previous;
  for (let i=0;i<52;i++) {
    const stamp = await new Promise(requestAnimationFrame);
    c.z = [32,38,44,38][Math.floor(i / 8) % 4];
    c.x = x + Math.sin(i / 8) * 2; c.y = y + Math.cos(i / 8);
    const start = performance.now(); c.paint();
    if (i>=12) { cpu.push(performance.now()-start); frame.push(stamp-previous); }
    previous=stamp;
  }
  c.x=x; c.y=y; c.z=zoom; c.paint();
  const stats=a=>{a.sort((x,y)=>x-y);return {median:a[20],p95:a[37]};};
  return {paint:stats(cpu),frame:stats(frame),samples:40};
}"""

SAMPLES = """async ({z, mode}) => {
  const c=window.qualityChart;
  const settings=performance.getEntriesByType('resource').find(e=>e.name.split('?')[0].endsWith('/settings.mjs'));
  (await import(settings.name)).setDetailedGraphics(mode==='painted');
  if (mode==='schematic') await c.art.marksReady;
  else {
    for(const sheet of ['land','materials','piece-bases','seals-0','unit-pieces']) c.art.source(sheet);
    await Promise.all([...c.art.images.values()].map(im=>im.decode().catch(()=>{})));
  }
  const cases=[
    ['Лес', {g:'Forest'}], ['Дичь', {g:'Forest',n:'Deer'}],
    ['Лагерь', {g:'Forest',work:{improvement:'Camp'}}],
    ['Дичь и лагерь', {g:'Forest',n:'Deer',work:{improvement:'Camp'}}],
    ['Железо и шахта', {g:'Hill',n:'Iron',work:{improvement:'Mine',road:'Road'}}],
    ['Рыба и лодки', {g:'Coast',n:'Fish',work:{improvement:'Fishing Boats'}}],
    ['Дружина на руднике', {g:'Hill',n:'Iron',owner:1,work:{improvement:'Mine'},units:[{id:741,type:'Warrior',k:307500,owner:1,hp:100}]}],
    ['Город и гарнизон',{g:'Plains',c:{name:'Рибе',owner:1,pop:3},units:[{id:742,type:'Warrior',k:307500,owner:1,hp:100}]}],
    ['Туман',{g:'Forest',v:false,work:{improvement:'Camp'},units:[{id:743,type:'Warrior',owner:2,k:307500,hp:100}]}]
  ];
  const k=300*1024+300;
  const previous={data:c.data, x:c.x, y:c.y, z:c.z, focus:c.focus, unit:c.unit};
  const original=c.art.token, calls=[];
  c.art.token=function(ctx,group,name,x,y,r,...rest){
    calls.push({group,name,x,y,r});return original.call(this,ctx,group,name,x,y,r,...rest);
  };
  const cellW=Math.ceil(Math.sqrt(3)*z+10),cellH=Math.ceil(2*z+8), gutter=10;
  const canvas=document.createElement('canvas'), a=canvas.getContext('2d');
  a.font='12px system-ui';
  const labelWidth=Math.ceil(Math.max(...cases.map(([name])=>a.measureText(name).width)));
  canvas.width=3*(Math.max(cellW,labelWidth)+gutter);canvas.height=(cellH+33)*3;
  a.fillStyle='#fbf3e5';a.fillRect(0,0,canvas.width,canvas.height);
  const hits=[];
  try {
    c.data=new Map();c.x=Math.sqrt(3)*300;c.y=450;c.z=z;c.focus=-1;c.unit=null;
    for(let i=0;i<cases.length;i++){
      const [name,props]=cases[i];c.data.clear();
      for(let j=-2;j<=2;j++) for(let l=-3;l<=3;l++){
        const id=(300+j)*1024+300+l;c.data.set(id,{k:id,g:props.g,v:true});
      }
      c.data.set(k,{k,v:true,...props});calls.length=0;c.paint();
      hits.push({name,marks:calls.map(({group,name,x,y,r})=>[group,name,+(x-c.el.clientWidth/2).toFixed(2),+(y-c.el.clientHeight/2).toFixed(2),+r.toFixed(2)])});
      const col=i%3,row=Math.floor(i/3),x=(col+.5)*canvas.width/3,y=row*(cellH+33);
      a.drawImage(c.el,c.el.width/2-cellW/2,c.el.height/2-cellH/2,cellW,cellH,x-cellW/2,y+2,cellW,cellH);
      a.font='12px system-ui';a.textAlign='center';a.fillStyle='#193540';a.fillText(name,x,y+cellH+17);
    }
    return {image:canvas.toDataURL(),hits};
  } finally {c.art.token=original;Object.assign(c,previous);c.draw();}
}"""


def run(origin, dest, binary, verify):
    dest.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=binary)
        for label, width, height in [("pc", 1440, 900), ("phone", 390, 844)]:
            ctx = browser.new_context(viewport={"width": width, "height": height},
                                      device_scale_factor=1, has_touch=label=="phone",
                                      is_mobile=label=="phone", reduced_motion="reduce")
            page = ctx.new_page()
            page.goto(origin+"/?training=realm")
            page.locator("#projects-toggle:enabled").wait_for()
            session = ctx.new_cdp_session(page)
            proto = session.send("Runtime.evaluate", {"expression":
                "(async()=>{const u=performance.getEntriesByType('resource').find(e=>e.name.includes('/league-board.mjs')).name;return (await import(u)).Chart.prototype})()",
                "awaitPromise":True})["result"]["objectId"]
            charts = session.send("Runtime.queryObjects", {"prototypeObjectId":proto})["objects"]["objectId"]
            session.send("Runtime.callFunctionOn", {"objectId":charts,"functionDeclaration":
                "function(){window.qualityChart=this[0]}"})
            page.wait_for_timeout(500)
            report={"timing":page.evaluate("("+BENCH+")(window.qualityChart)"),"scenes":{}}
            for mode in ["painted","schematic"]:
                for size in [16,36,64]:
                    result=page.evaluate(SAMPLES, {"z":size,"mode":mode})
                    key=f"{mode}-{size}"
                    (dest/f"{label}-{key}.png").write_bytes(base64.b64decode(result["image"].split(",")[1]))
                    report["scenes"][key]=result["hits"]
                    assert not result["hits"][-1]["marks"], "Fog exposed a unit or improvement"
                    if verify and size == 16:
                        assert [m[0] for m in result["hits"][6]["marks"]] == ["units"]
                    if verify and size >= 26:
                        for case in result["hits"][3:7]:
                            groups=[m[0] for m in case["marks"]]
                            assert "improvements" in groups and "resources" in groups,(mode,size,case)
                        assert "units" in [m[0] for m in result["hits"][6]["marks"]]
            (dest/f"{label}-map.json").write_text(json.dumps(report,ensure_ascii=False))
            ctx.close()
        browser.close()


def midgard(source, dest, binary, verify, widths):
    """Reproduce the 12-pass player test. A narrow viewport is still a desktop benchmark."""
    dest.mkdir(parents=True, exist_ok=True)
    sizes = {1440: 900, 390: 844}
    digest = hashlib.sha256(source.read_bytes()).hexdigest()
    with sync_playwright() as pw, pw.chromium.launch(executable_path=binary) as browser:
        for width in widths:
            phone = width == 390
            with browser.new_context(viewport=dict(width=width, height=sizes[width]), offline=True,
                                     is_mobile=phone, has_touch=phone, device_scale_factor=2 if phone else 1,
                                     accept_downloads=True) as context:
                page = context.new_page()
                page.goto(source.resolve().as_uri())
                page.locator('#fjord-tools').click()
                with page.expect_download(timeout=360_000) as download:
                    page.locator('#fjord-test').click()
                    page.locator('#fjord-result:not(:empty)').wait_for(timeout=350_000)
                    print(page.locator('#fjord-result').inner_text(), flush=True)
                path = dest / f'perf-{width}.json'
                download.value.save_as(path)
                result = json.loads(path.read_text())
                (dest / f'perf-{width}.sha256').write_text(digest + '\n')
                assert result['environment']['viewport'] == [width, sizes[width]]
                assert not result['smoke'] and result['repetitions'] == 3
                assert len(result['runs']) == 12 and len(result['summary']) == 4
                assert all(row['durationMs'] >= 20_000 for row in result['runs'])
                assert not result['environment']['physicalDeviceVerified']
                if verify and not phone:
                    for row in result['summary']:
                        if row['mode'] == '2.5D':
                            assert row['frameMs']['p95'] <= 20, row


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("origin", help="Server URL, or a built fjord HTML file with --midgard")
    parser.add_argument("directory",type=Path)
    parser.add_argument("--executable")
    parser.add_argument("--check",action="store_true")
    parser.add_argument("--midgard", action="store_true", help="Run the same comparison available on a phone")
    parser.add_argument("--width", type=int, choices=[1440,390], help="Run one Midgard viewport")
    args=parser.parse_args()
    if args.midgard:
        midgard(Path(args.origin), args.directory, args.executable, args.check, [args.width] if args.width else [1440,390])
    else:
        run(args.origin.rstrip("/"),args.directory,args.executable,args.check)
