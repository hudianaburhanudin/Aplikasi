#!/usr/bin/env python3
"""Buat preview.html + preview.png layout keyboard dari data generate.py."""
import subprocess, os, sys
import generate as g
ROWS=[[18,19,20,21,23,22,26,28,25,29,27,24],[12,13,14,15,17,16,32,34,31,35,33,30],[0,1,2,3,5,4,38,40,37,41,39],[6,7,8,9,11,45,46,43,47,44]]
def out(m,code):
    r=g.rule_for(m,code)
    if not r: return ''
    st='M' if m else 'none'
    o=r('none' if m==0 else 'M')[0]
    if m==0 and code in g.KEYS and g.KEYS[code][0]=='n': return 'ن'
    return o
def board(m,title):
    h='<h2>%s</h2>'%title
    for i,row in enumerate(ROWS):
        h+='<div class="row" style="margin-left:%dpx">'%(i*22)
        for c in row:
            base,sh=g.KEYS[c]
            lab = (sh if m==1 else base).upper() if m!=1 or sh.isalpha() else sh
            lab = sh if m==1 else base
            o=out(m,c)
            if m==0 and base=='e': o='∅'
            ar=any('\u0600'<=ch<='\u06ff' for ch in o)
            h+='<div class="k"><span class="l">%s</span><span class="a" style="direction:%s">%s</span></div>'%(lab.upper() if base.isalpha() else lab,'rtl' if ar else 'ltr',o.replace('<','&lt;'))
        h+='</div>'
    return h
html='''<meta charset=utf-8><style>
body{font-family:-apple-system,Helvetica,sans-serif;background:#f2f2f7;margin:24px;width:1020px}
h1{font-size:22px;margin:0 0 4px}p{margin:0 0 14px;color:#555;font-size:14px}h2{font-size:15px;margin:18px 0 6px;color:#333}
.row{display:flex;gap:6px;margin-bottom:6px}
.k{width:64px;height:64px;background:#fff;border-radius:9px;box-shadow:0 1px 2px #0004;position:relative;display:flex;align-items:center;justify-content:center}
.l{position:absolute;left:6px;top:4px;font-size:11px;color:#888}
.a{font-size:30px;font-family:"DejaVu Sans","Geeza Pro",serif;direction:rtl;padding-top:8px}
.n{font-size:13px;color:#444;margin-top:14px;line-height:1.6}
</style><h1>Pegon Indonesia — preview layout</h1><p>Huruf Latin kecil di pojok = tombol yang ditekan. Huruf besar = hasil pegon.</p>'''
html+=board(0,'Normal')+board(1,'Shift (huruf Arab, E = e taling)')+board(2,'Option')
html+='''<div class=n><b>Contoh:</b> su → سو &nbsp; bahasa → باهاسا &nbsp; nyata → ۑاتا &nbsp; dengan → دڠان &nbsp; yaitu → يائيتو &nbsp; itu → إيتو<br>
<b>Digraf:</b> n+g → ڠ &nbsp; n+y → ۑ &nbsp; <b>Awal kata:</b> a → أ, i → إي, u/o → أو &nbsp; <b>Setelah vokal:</b> i → ئي, u → ؤ</div>'''
open('preview.html','w').write(html)
js='''const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const p=await b.newPage({deviceScaleFactor:2,viewport:{width:1070,height:900}});
await p.goto('file://'+process.argv[2]);await p.screenshot({path:process.argv[3],fullPage:true});await b.close()})()'''
open('/tmp/shot.js','w').write(js)
subprocess.run(['node','/tmp/shot.js',os.path.abspath('preview.html'),os.path.abspath('preview.png')],check=True,env=dict(os.environ,NODE_PATH=subprocess.check_output(['npm','root','-g']).decode().strip()))
