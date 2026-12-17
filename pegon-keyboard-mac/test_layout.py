#!/usr/bin/env python3
"""Simulasi pengetikan dari file .keylayout yang dihasilkan (tanpa perlu Mac)."""
import re, sys, xml.etree.ElementTree as ET
from generate import build, KEYS
xml,_ = build()
root = ET.fromstring(xml.replace('version="1.1"','version="1.0"',1)
        .replace('&#x0008;','').encode()) if False else None
# parser XML 1.0 menolak karakter kontrol; ganti ke token aman sebelum parse
safe = re.sub(r'&#x00(0[0-8BCEF]|1[0-9A-F]|7F);', lambda m:'&#x2400;', xml)
safe = safe.replace('version="1.1"','version="1.0"',1)
safe = re.sub(r'<!DOCTYPE[^>]*>','',safe)
root = ET.fromstring(safe.encode())
acts = {a.get('id'):{w.get('state'):(w.get('output') or '',w.get('next')) for w in a} for a in root.iter('action')}
kmaps = {int(k.get('index')):{int(x.get('code')):x.get('action') for x in k} for k in root.iter('keyMap')}
code_of = {}
for c,(b,s) in KEYS.items(): code_of[b]=(c,0); code_of[s]=(c,1) if s!=b else code_of[b]
def type_(text):
    st='none'; out=''
    for ch in text:
        c,m = code_of[ch]
        if ch.isupper(): m=1
        w = acts[kmaps[m][c]].get(st) or acts[kmaps[m][c]]['none']
        out+=w[0]; st = w[1] or 'none'
    if st=='N': out+='ن'
    return out
tests = {
 'bahasa':'باهاسا','masih':'ماسيه','mati':'ماتي','satu':'ساتو','tahu':'تاهو','kata':'كاتا',
 'sambil':'سامبيل','tulisan':'توليسan'.replace('an','ان'),'mirip':'ميريڤ','pilih':'ڤيليه','minum':'مينوم',
 'kira':'كيرا','bila':'بيلا','dari':'داري','sini':'سيني','nyata':'ۑاتا','menyimpang':'مۑيمڤاڠ',
 'penyanyi':'ڤۑاۑي','menyingkir':'مۑيڠكير','itu':'إيتو','adalah':'أداله'.replace('أداله','أدالاه'),
 'atao':'أتاو','akan':'أكان','untuk':'أونتوك','olEh':'أوليه','orang':'أوراڠ','selain':'سلائين',
 'yaitu':'يائيتو','lain':'لائين','kalau':'كالاؤ','engkau':'اڠكاؤ',
 'yang':'ياڠ','dengan':'دڠان','contoh':'چونتوه','juga':'جوگا','pada':'ڤادا','seperti':'سڤرتي',
 'sebut':'سبوت','menjadi':'منجادي','hukumnya':'هوكومۑا','maknanya':'ماكناۑا','darinya':'داريۑا',
 'padanya':'ڤاداۑا','bEda':'بيدا','bisa':'بيسا','harus':'هاروس','pasti':'ڤاستي','datang':'داتاڠ',
 'penanda':'ڤناندا','mencakup':'منچاكوڤ','mencakupnya':'منچاكوڤۑا','bentuk':'بنتوك','ngg':'ڠگ',
 'ini':'إيني','termasuk':'ترماسوك','terlihat':'ترليهات','1-2 3':'١-٢ ٣',
}
bad=0
for k,v in tests.items():
    r=type_(k)
    ok = r==v
    if not ok: bad+=1
    print(('OK  ' if ok else 'GAGAL'),k,r,'' if ok else '(harap %s)'%v)
print('gagal:',bad)
