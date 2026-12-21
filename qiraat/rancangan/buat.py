"""Membuat artboard rancangan (tahap 2). Jalankan: python3 buat.py <folder-keluaran>"""
import json, pathlib, sys

out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)

L = dict(bg='#FAF6EC', card='#FFFFFF', line='#E6DCC3', ink='#1B2140', muted='#575C70',
         pri='#1E2A5A', onpri='#FFFFFF', gold='#C99A3E', goldink='#76530F', soft='#F3ECDA')
D = dict(bg='#0E1326', card='#171E38', line='#2C355A', ink='#EEF0FA', muted='#AAB1CC',
         pri='#E0B25A', onpri='#171203', gold='#E0B25A', goldink='#EBC477', soft='#222B4C')

def svg(d, s=22, c='currentColor', fill='none'):
    return f'<svg width="{s}" height="{s}" viewBox="0 0 24 24" fill="{fill}" stroke="{c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="{d}"></path></svg>'
HOME='M3 11l9-7 9 7v9H3z M9 20v-6h6v6'
NOTE='M9 18V5l11-2v13 M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3z M20 16a3 3 0 1 1-3-3 3 3 0 0 1 3 3z'
DUMB='M4 12h16 M6 7v10 M18 7v10'
MIC='M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z M5 11a7 7 0 0 0 14 0 M12 18v3'
USER='M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21a8 8 0 0 1 16 0'
PLAY='M7 5l12 7-12 7z'; BACK='M15 5l-7 7 7 7'; CHEV='M9 5l7 7-7 7'; CHECK='M5 13l4 4 10-11'
LOCK='M6 11h12v9H6z M9 11V8a3 3 0 0 1 6 0v3'; LOOP='M4 12a8 8 0 0 1 14-5l2 2 M20 4v5h-5 M20 12a8 8 0 0 1-14 5l-2-2 M4 20v-5h5'

def card(t, inner, extra=''):
    return f'<div style="background:{t["card"]};border:1px solid {t["line"]};border-radius:16px;padding:16px;display:flex;flex-direction:column;gap:10px;{extra}">{inner}</div>'
def badge(t, text):
    return f'<span style="align-self:flex-start;font-size:12px;font-weight:700;color:{t["goldink"]};border:1px solid {t["gold"]};border-radius:999px;padding:3px 10px">{text}</span>'
def ar(text, size=22, color='inherit'):
    return f'<span lang="ar" dir="rtl" style="font-family:Amiri,serif;font-size:{size}px;line-height:1.5;color:{color}">{text}</span>'
def small(t, text): return f'<span style="font-size:13px;line-height:1.45;color:{t["muted"]}">{text}</span>'
def h2(text): return f'<h2 style="margin:0;font-size:16px;font-weight:700">{text}</h2>'
def bar(t, pct):
    return f'<div style="height:8px;border-radius:8px;background:{t["soft"]}"><div style="width:{pct}%;height:8px;border-radius:8px;background:{t["gold"]}"></div></div>'
def btn(t, text, href, solid=True, icon=''):
    bg, fg = (t['pri'], t['onpri']) if solid else ('transparent', t['ink'])
    return f'<a href="{href}" style="display:flex;align-items:center;justify-content:center;gap:8px;min-height:48px;border-radius:12px;background:{bg};color:{fg};border:1.5px solid {t["pri"] if solid else t["line"]};font-weight:700;font-size:15px;text-decoration:none">{icon}{text}</a>'

def nav(t, active):
    items=[('Beranda',HOME,'Main.dc.html'),('Lagu',NOTE,'DaftarLagu.dc.html'),('Latihan',DUMB,'Latihan.dc.html'),('Rekaman',MIC,None),('Profil',USER,None)]
    cells=''
    for name,icon,href in items:
        on = name==active
        st=f'flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-height:56px;font-size:12px;font-weight:{700 if on else 500};color:{t["ink"] if on else t["muted"]};text-decoration:none'
        pill=f'<span style="display:flex;padding:3px 14px;border-radius:999px;background:{t["soft"] if on else "transparent"}">{svg(icon)}</span>'
        cells+= f'<a href="{href}" style="{st}">{pill}{name}</a>' if href else f'<span style="{st}">{pill}{name}</span>'
    return f'<nav style="display:flex;background:{t["card"]};border-top:1px solid {t["line"]};padding:6px 4px 10px">{cells}</nav>'

def top(t, title, back=None, arab=''):
    b=f'<a href="{back}" aria-label="Kembali" style="display:flex;align-items:center;justify-content:center;width:44px;height:44px;margin-left:-10px;color:{t["ink"]}">{svg(BACK)}</a>' if back else ''
    return f'<header style="display:flex;align-items:center;gap:6px;padding:18px 16px 8px">{b}<h1 style="margin:0;flex:1;font-size:22px;font-weight:800">{title}</h1>{arab}</header>'

def page(name, title, t, body, h, footer=''):
    html=f'''<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=Plus+Jakarta+Sans:wght@400;500;700;800&display=swap">
<style>body{{margin:0}}a{{color:inherit}}a:hover{{color:inherit}}</style>
</helmet>
<div style="width:390px;height:{h}px;box-sizing:border-box;display:flex;flex-direction:column;overflow:hidden;background:{t["bg"]};color:{t["ink"]};font-family:'Plus Jakarta Sans',sans-serif">
{body}
{footer}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":390,"height":{h}}}}}'>
class Component extends DCLogic {{
renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''
    (out/name).write_text(html)

def main_col(inner): return f'<main style="flex:1;display:flex;flex-direction:column;gap:12px;padding:4px 16px 16px;min-height:0">{inner}</main>'

# 1 Beranda
t=L
tiles=''.join(f'<a href="{h}" style="background:{t["card"]};border:1px solid {t["line"]};border-radius:16px;padding:14px;display:flex;flex-direction:column;gap:6px;text-decoration:none"><span style="color:{t["goldink"]};display:flex">{svg(i,26)}</span><span style="font-weight:700;font-size:15px">{n}</span>{small(t,s)}</a>' for n,s,i,h in [
 ('Mujawwad','7 lagu',NOTE,'DaftarLagu.dc.html'),('Tartil','Mulai Juz 30',LOOP,'DaftarLagu.dc.html'),('Latihan Dasar','Napas, suara, tajwid',DUMB,'Latihan.dc.html'),('Simulasi MTQ','Terbuka di tingkat Mahir',LOCK,'Latihan.dc.html')])
week=''.join(f'<div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:4px"><div style="width:16px;height:{v}px;border-radius:5px;background:{t["pri"] if v>4 else t["line"]}"></div><span style="font-size:12px;color:{t["muted"]}">{d}</span></div>' for d,v in zip(['Sn','Sl','Rb','Km','Jm','Sb','Ah'],[36,48,24,52,30,4,4]))
page('Main.dc.html','Beranda',t,
 f'<header style="padding:22px 16px 8px;display:flex;flex-direction:column;gap:2px"><h1 style="margin:0;font-size:22px;font-weight:800">Qira\'at bit Taghonni</h1>{small(t,"Assalamu’alaikum · Tingkat Pemula")}</header>'+
 main_col(
  f'<div style="background:{t["pri"]};color:{t["onpri"]};border-radius:16px;padding:16px;display:flex;flex-direction:column;gap:10px"><span style="font-size:13px;color:#C9CFEA">Lanjutkan latihan</span><div style="display:flex;justify-content:space-between;align-items:center"><span style="font-size:20px;font-weight:800">Bayati · Nawa</span>{ar("بياتي",26,"#F0CF8A")}</div><span style="font-size:13px;color:#C9CFEA">Potongan 2 dari 4</span><a href="Pelajaran.dc.html" style="display:flex;align-items:center;justify-content:center;gap:8px;min-height:48px;border-radius:12px;background:{t["gold"]};color:#1B1503;font-weight:800;text-decoration:none">{svg(PLAY,18,fill="currentColor")}Lanjutkan</a></div>'+
  card(t, f'<div style="display:flex;justify-content:space-between;align-items:center">{h2("Target hari ini")}<span style="font-size:14px;font-weight:700">10 / 15 menit</span></div>{bar(t,66)}')+
  f'<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px">{tiles}</div>'+
  card(t, f'{h2("Progres minggu ini")}<div style="display:flex;height:74px">{week}</div>')
 ), 844, nav(t,'Beranda'))

# 2 Daftar Lagu
def seg(t):
    return f'<div style="display:flex;gap:4px;padding:4px;border-radius:14px;background:{t["soft"]}"><span style="flex:1;text-align:center;padding:11px 0;border-radius:10px;background:{t["card"]};font-weight:800;font-size:14px">Mujawwad</span><span style="flex:1;text-align:center;padding:11px 0;font-weight:500;font-size:14px;color:{t["muted"]}">Tartil</span></div>'
rows=''
for i,(n,a,sub,prog,state) in enumerate([('Bayati','بياتي','4 tingkatan',50,'open'),('Shoba','صبا','4 tingkatan',0,'lock'),('Hijaz','حجاز','3 tingkatan',0,'lock'),('Nahawand','نهاوند','4 tingkatan',0,'lock'),('Rost','رست','3 tingkatan',0,'lock'),('Jiharkah','جهاركاه','3 tingkatan',0,'lock'),('Sikah','سيكاه','4 tingkatan',0,'lock')],1):
    right=svg(CHEV if state=='open' else LOCK,20,t['muted'])
    href=' href="DetailLagu.dc.html"' if n=='Bayati' else ''
    tag='a' if href else 'div'
    rows+=f'<{tag}{href} style="display:flex;align-items:center;gap:12px;background:{t["card"]};border:1px solid {t["line"]};border-radius:16px;padding:10px 14px;text-decoration:none"><span style="width:34px;height:34px;border-radius:10px;background:{t["soft"]};display:flex;align-items:center;justify-content:center;font-weight:800">{i}</span><div style="flex:1;display:flex;flex-direction:column;gap:4px"><span style="font-weight:700;font-size:16px">{n}</span>{small(t,sub+(" · "+str(prog)+"% selesai" if prog else ""))}</div>{ar(a,22,t["goldink"])}{right}</{tag}>'
page('DaftarLagu.dc.html','Daftar Lagu',t, top(t,'Lagu')+main_col(seg(t)+f'<div style="display:flex;flex-direction:column;gap:8px">{rows}</div>'), 844, nav(t,'Lagu'))

# 3 Detail Lagu
def mark(kind,t):
    d={'naik':'M5 19L19 5 M9 5h10v10','turun':'M5 5l14 14 M19 9v10H9','panjang':'M3 12h18 M3 8v8 M21 8v8'}[kind]
    return f'<span style="display:flex;color:{t["goldink"]}">{svg(d,14)}</span>'
def ayah(t):
    segs=[(84,'naik'),(58,'panjang'),(96,'turun'),(70,'naik'),(52,'panjang'),(88,'turun')]
    s=''.join(f'<span style="display:flex;flex-direction:column;align-items:center;gap:4px">{mark(k,t)}<span style="width:{w}px;height:14px;border-radius:7px;background:{t["soft"]}"></span></span>' for w,k in segs)
    s+=f'<span role="img" aria-label="Waqaf" style="width:10px;height:10px;border-radius:5px;background:{t["gold"]};margin-bottom:2px"></span>'
    leg=''.join(f'<span style="display:flex;align-items:center;gap:4px;font-size:12px;color:{t["muted"]}">{mark(k,t)}{n}</span>' for k,n in [('naik','Naik'),('turun','Turun'),('panjang','Panjang')])
    leg+=f'<span style="display:flex;align-items:center;gap:6px;font-size:12px;color:{t["muted"]}"><span style="width:8px;height:8px;border-radius:4px;background:{t["gold"]}"></span>Waqaf</span>'
    return f'<div dir="rtl" style="display:flex;flex-wrap:wrap;gap:10px 8px;align-items:flex-end">{s}</div>{small(t,"Ayat berharakat dimuat dari Tanzil atau Kemenag")}<div style="display:flex;flex-wrap:wrap;gap:14px">{leg}</div>'
def contour(t,label):
    return f'<svg width="100%" height="64" viewBox="0 0 320 64" preserveAspectRatio="none" role="img" aria-label="{label}"><path d="M0 46H320 M0 24H320" stroke="{t["line"]}" stroke-width="1" fill="none"></path><path d="M4 50C30 50 40 34 66 34S104 46 132 40S170 14 200 16S238 38 262 36S296 52 316 50" stroke="{t["pri"]}" stroke-width="3" fill="none" stroke-linecap="round"></path></svg>'
def chips(t,names,on):
    return '<div style="display:flex;flex-wrap:wrap;gap:6px">'+''.join(f'<span style="display:flex;align-items:center;min-height:44px;padding:0 9px;border-radius:999px;font-size:13px;font-weight:700;border:1.5px solid {t["pri"] if n==on else t["line"]};background:{t["pri"] if n==on else t["card"]};color:{t["onpri"] if n==on else t["ink"]}">{n}</span>' for n in names)+'</div>'
def player(t,available=True):
    if not available:
        return f'<div style="display:flex;align-items:center;gap:10px;min-height:48px;padding:0 14px;border:1.5px dashed {t["line"]};border-radius:12px;font-size:14px;color:{t["muted"]}">{svg(MIC,18)}Audio belum tersedia</div>'
    pill=lambda x: f'<span style="display:flex;align-items:center;justify-content:center;min-width:44px;height:44px;padding:0 6px;border:1px solid {t["line"]};border-radius:12px;font-size:13px;font-weight:700">{x}</span>'
    return f'<div style="display:flex;align-items:center;gap:8px"><button aria-label="Putar contoh guru" style="width:48px;height:48px;border-radius:24px;border:0;background:{t["pri"]};color:{t["onpri"]};display:flex;align-items:center;justify-content:center">{svg(PLAY,18,fill="currentColor")}</button><div style="flex:1">{bar(t,35)}</div>{pill("0,75x")}{pill("A-B")}{pill(svg(LOOP,18))}</div>'
page('DetailLagu.dc.html','Detail Lagu Bayati',t,
 top(t,'Bayati','DaftarLagu.dc.html',ar('بياتي',30,t['goldink']))+
 main_col(
  card(t, badge(t,'Perlu ditashih')+h2('Karakter dan letak penggunaan')+small(t,'[Penjelasan singkat diisi dan disetujui guru]'))+
  h2('Tingkatan')+chips(t,['Qarar','Nawa','Jawab','Jawabul jawab'],'Qarar')+
  card(t, h2('Contoh guru · Qarar')+player(t,False))+
  card(t, h2('Ayat latihan')+ayah(t))+
  card(t, h2('Kontur nada')+contour(t,'Kontur nada contoh: naik bertahap lalu turun')+small(t,'Alat bantu saja, bukan penentu benar atau salah.'))+
  btn(t,'Tirukan','Pelajaran.dc.html',True,svg(MIC,18))
 ), 920)

# 4 Pelajaran (mode gelap)
t=D
steps=''.join(f'<div style="flex:1;display:flex;flex-direction:column;gap:6px;align-items:center"><div style="align-self:stretch;height:6px;border-radius:6px;background:{t["gold"] if i<=1 else t["line"]}"></div><span style="font-size:11px;font-weight:{800 if i==1 else 500};color:{t["ink"] if i<=1 else t["muted"]}">{n}</span></div>' for i,n in enumerate(['Dengar','Potongan','Satu ayat','Rekam','Nilai']))
page('Pelajaran.dc.html','Pelajaran tirukan (mode gelap)',t,
 top(t,'Bayati · Nawa','DetailLagu.dc.html')+
 main_col(
  f'<div style="display:flex;gap:6px">{steps}</div>'+
  card(t, f'<div style="display:flex;justify-content:space-between">{h2("Potongan 2 dari 4")}<span style="font-size:13px;color:{t["muted"]}">Ulangi 3x</span></div>'+ayah(t))+
  card(t, h2('Contoh guru')+player(t)+contour(t,'Kontur nada contoh guru'))+
  card(t, h2('Suara saya')+f'<div style="display:flex;align-items:center;gap:12px"><button aria-label="Mulai rekam" style="width:64px;height:64px;border-radius:32px;border:0;background:{t["pri"]};color:{t["onpri"]};display:flex;align-items:center;justify-content:center">{svg(MIC,28)}</button>{small(t,"Izin mikrofon diminta saat tombol ini ditekan.")}</div>')+
  f'<div style="flex:1"></div>'+btn(t,'Bandingkan bergantian','#',False,svg(LOOP,18))+btn(t,'Potongan berikutnya','DetailLagu.dc.html')
 ), 844)

# 5 Latihan Dasar
t=L
def row(icon,title,sub):
    return f'<div style="display:flex;align-items:center;gap:12px;background:{t["card"]};border:1px solid {t["line"]};border-radius:16px;padding:14px"><span style="width:40px;height:40px;border-radius:12px;background:{t["soft"]};color:{t["goldink"]};display:flex;align-items:center;justify-content:center">{svg(icon)}</span><div style="flex:1;display:flex;flex-direction:column;gap:3px"><span style="font-weight:700;font-size:15px">{title}</span>{small(t,sub)}</div>{svg(CHEV,20,t["muted"])}</div>'
page('Latihan.dc.html','Latihan Dasar',t, top(t,'Latihan Dasar')+main_col(
  card(t, h2('Pernapasan')+f'<div style="display:flex;justify-content:center"><div style="width:148px;height:148px;border-radius:74px;border:10px solid {t["gold"]};display:flex;flex-direction:column;align-items:center;justify-content:center"><span style="font-size:36px;font-weight:800">4</span><span style="font-size:14px;font-weight:700">Tarik</span></div></div><div style="display:flex;justify-content:center;gap:18px">{small(t,"Tarik 4 dtk")}{small(t,"Tahan 4 dtk")}{small(t,"Lepas 8 dtk")}</div><span style="text-align:center;font-size:13px;font-weight:700;color:{t["goldink"]}">Berhenti bila pusing.</span>'+btn(t,'Mulai','#'))+
  row(NOTE,'Pemanasan suara','Tangga nada rendah ke tinggi')+
  row(CHECK,'Tajwid, makhraj, waqaf','Didahulukan daripada lagu')+
  row(USER,'Adab tilawah','Ringkas')+
  row(LOCK,'Simulasi MTQ','Bayati pembuka sampai Bayati penutup')
 ), 844, nav(t,'Latihan'))

names=['Main','DaftarLagu','DetailLagu','Pelajaran','Latihan']
titles=['1. Beranda','2. Daftar Lagu','3. Detail Lagu','4. Pelajaran (mode gelap)','5. Latihan Dasar']
heights=[844,844,920,844,844]
boards={f'{n}.dc.html':{'x':i*470,'y':0,'w':390,'h':h,'title':ti,'is_interactive':True} for i,(n,ti,h) in enumerate(zip(names,titles,heights))}
(out/'canvas.json').write_text(json.dumps({"v":3,"createdOnFiles":{"v":1,"at":"2026-12-21T00:00:00Z"},"title":"Rancangan Qira'at bit Taghonni","launch":{"view":"canvas"},"pages":[],"boards":boards,"order":list(boards),"notes":{},"designSystems":[]},ensure_ascii=False,indent=1))
