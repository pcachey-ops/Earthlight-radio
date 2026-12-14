import json
T = {
 'iss':   dict(bg='c-iss.png', layout='full', pos='center', accent='#5aa2ff', pill='LIVE POSITION', big=['EARTH FROM THE','SPACE STATION'], sub='17,000+ mph · NASA footage', side='left'),
 'night': dict(bg='c-night.png', layout='globe', accent='#5ff0c8', pill='LIVE AURORA FORECAST', big=['EARTH','AT NIGHT'], sub='Slow music for sleep', side='left'),
 'storm': dict(bg='c-storm.png', layout='full', pos='center', accent='#7cf06a', pill='LIVE RADAR', big=['U.S. WEATHER','RIGHT NOW'], sub='Radar · warnings · satellite', side='left'),
 'sky':   dict(bg='c-sky.jpg', layout='full', pos='center', accent='#ffb347', pill='LAUNCH COUNTDOWNS', big=['ROCKET','LAUNCHES','& NIGHT SKY'], sub='Meteor showers · eclipses', side='left', credit='Photo: NASA/Joel Kowsky'),
 'abyss': dict(bg='c-abyss.png', layout='full', pos='center', accent='#45d4ff', pill='LIVE OCEAN DATA', big=['DEEP','SEA'], sub='NOAA dive footage', side='left'),
 'pulse': dict(bg='c-pulse.png', layout='globe', accent='#ff6a4d', pill='LIVE EARTHQUAKES & STORMS', big=['EARTH','RIGHT NOW'], sub='Live events on a 3D globe', side='left', gr='0px'),
}
css = '''
*{margin:0;box-sizing:border-box}
body{width:1280px;height:720px;overflow:hidden;background:#04060c;font-family:Inter,sans-serif;position:relative}
.bg{position:absolute;inset:0;background-size:cover}
.globe{position:absolute;right:var(--gr,-30px);top:-10px;height:740px}
.shade{position:absolute;inset:0}
.txt{position:absolute;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;gap:22px;padding:0 56px;width:760px}
.pill{align-self:flex-start;display:flex;align-items:center;gap:12px;background:#e0242f;color:#fff;font-weight:900;font-size:34px;letter-spacing:1px;padding:8px 22px 8px 18px;border-radius:10px;box-shadow:0 4px 18px rgba(0,0,0,.5)}
.dot{width:18px;height:18px;border-radius:50%;background:#fff}
.big{color:#fff;font-weight:900;font-size:104px;line-height:.95;letter-spacing:-3px;text-transform:uppercase;text-shadow:0 6px 30px rgba(0,0,0,.85),0 2px 4px rgba(0,0,0,.9)}
.big span.a{color:var(--a)}
.sub{color:#fff;font-weight:800;font-size:40px;letter-spacing:-.5px;text-shadow:0 3px 14px rgba(0,0,0,.95)}
.brand{position:absolute;bottom:22px;font-weight:700;font-size:24px;letter-spacing:6px;color:rgba(255,255,255,.85);text-shadow:0 2px 8px #000}
.brand b{color:#ffd88a;font-weight:900}
.credit{position:absolute;bottom:10px;right:16px;font-size:14px;color:rgba(255,255,255,.6)}
'''
for k,t in T.items():
    side=t['side']
    if t['layout']=='globe':
        media=f"<img class=globe src='{t['bg']}'>"
        shade="linear-gradient(90deg,rgba(4,6,12,.95) 0%,rgba(4,6,12,.6) 45%,rgba(4,6,12,0) 65%)"
    else:
        media=f"<div class=bg style=\"background-image:url('{t['bg']}');background-position:{t['pos']}\"></div>"
        d='90deg' if side=='left' else '270deg'
        shade=f"linear-gradient({d},rgba(2,4,10,.88) 0%,rgba(2,4,10,.55) 42%,rgba(2,4,10,0) 70%)"
    lines=t['big']; 
    bight='<br>'.join(f"<span class=a>{l}</span>" if i==len(lines)-1 else l for i,l in enumerate(lines))
    pos='left:0' if side=='left' else 'right:0;align-items:flex-end;text-align:right'
    pillalign='' if side=='left' else 'style="align-self:flex-end"'
    brandpos='left:58px' if side=='left' else 'right:58px'
    credit=f"<div class=credit>{t['credit']}</div>" if t.get('credit') else ''
    html=f"""<!doctype html><html><head><meta charset=utf-8><style>{css}</style></head><body style='--a:{t["accent"]};--gr:{t.get("gr","-30px")}'>
{media}<div class=shade style="background:{shade}"></div>
<div class=txt style="{pos}"><div class=pill {pillalign}><span class=dot></span>{t['pill']}</div><div class=big>{bight}</div><div class=sub>{t['sub']}</div></div>
<div class=brand style="{brandpos}">EARTHLIGHT <b>RADIO</b></div>{credit}</body></html>"""
    open(f'/tmp/th/t-{k}.html','w').write(html)
