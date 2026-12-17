#!/usr/bin/env python3
"""Pembuat layout keyboard macOS (.keylayout) "Pegon Indonesia".

Aturan huruf mengikuti skill pegon-indonesia (gaya Terjemah Imrithi).
Jalankan:  python3 generate.py   -> menulis "Pegon Indonesia.bundle"
"""
import os, sys
from xml.sax.saxutils import quoteattr

NAME = "Pegon Indonesia"
BUNDLE_ID = "org.pegon.keyboardlayout.pegon-indonesia"

# ---- kode tombol Mac (ANSI) -> karakter QWERTY (dasar, shift)
KEYS = {
 0:('a','A'),1:('s','S'),2:('d','D'),3:('f','F'),4:('h','H'),5:('g','G'),
 6:('z','Z'),7:('x','X'),8:('c','C'),9:('v','V'),11:('b','B'),12:('q','Q'),
 13:('w','W'),14:('e','E'),15:('r','R'),16:('y','Y'),17:('t','T'),
 18:('1','!'),19:('2','@'),20:('3','#'),21:('4','$'),22:('6','^'),23:('5','%'),
 24:('=','+'),25:('9','('),26:('7','&'),27:('-','_'),28:('8','*'),29:('0',')'),
 30:(']','}'),31:('o','O'),32:('u','U'),33:('[','{'),34:('i','I'),35:('p','P'),
 37:('l','L'),38:('j','J'),39:("'",'"'),40:('k','K'),41:(';',':'),42:('\\','|'),
 43:(',','<'),44:('/','?'),45:('n','N'),46:('m','M'),47:('.','>'),50:('`','~'),
 49:(' ',' '),
}
SPECIAL = {36:'\r',48:'\t',51:'\x08',53:'\x1b',76:'\x03',117:'\x7f',
           115:'\x01',119:'\x04',116:'\x0b',121:'\x0c',
           123:'\x1c',124:'\x1d',125:'\x1f',126:'\x1e'}
KEYPAD = {82:'0',83:'1',84:'2',85:'3',86:'4',87:'5',88:'6',89:'7',91:'8',92:'9',
          65:'.',67:'*',69:'+',75:'/',78:'-',81:'='}

CONS = dict(q='ق',w='و',r='ر',t='ت',y='ي',p='ڤ',s='س',d='د',f='ف',g='گ',
            h='ه',j='ج',k='ك',l='ل',z='ز',x='خ',c='چ',v='ف',b='ب',m='م')
HINDI = '٠١٢٣٤٥٦٧٨٩'
PUNCT = {',':'،',';':'؛'}
SHIFT_PUNCT = {'/':'؟'}
# Shift: huruf Arab / khusus
SHIFT_L = dict(A='ع',H='ح',S='ش',D='ض',T='ط',Z='ظ',C='ث',G='غ',R='ذ',
               N='ڠ',Y='ۑ',O='ء',I='ئ',U='ؤ',J='ژ',W='ؤ')
# Option: tambahan Arab
OPT_L = dict(a='آ',s='ص',h='ة',t='ط',d='ض',z='ظ',q='ء',g='غ',c='ث',r='ذ',
             x='خ',j='ژ',n='ڠ',y='ۑ',w='ؤ',u='ؤ',i='ئ',o='ء')

STATES = ['none','M','V','N']   # none=awal kata, M=setelah konsonan, V=setelah vokal, N=n tertunda

def cons_rule(ch):
    return lambda st: (ch,'M')

def vowel_rule(kind):
    def f(st):
        init = st=='none'; after_v = st=='V'
        if kind=='a': return ('أ' if init else 'ا','V')
        if kind=='i': return ('إي' if init else ('ئي' if after_v else 'ي'),'V')
        if kind=='u': return ('أو' if init else ('ؤ' if after_v else 'و'),'V')
        if kind=='o': return ('أو' if init else 'و','V')
        if kind=='taling': return ('إي' if init else 'ي','V')
        if kind=='pepet': return ('ا' if init else '','M')
    return f

def rule_for(map_idx, code):
    """Kembalikan fungsi state -> (output, next) atau None."""
    if code in SPECIAL:
        o = SPECIAL[code]; return lambda st: (o,None)
    if code in KEYPAD:
        o = KEYPAD[code]; return lambda st: (o,None)
    if code not in KEYS: return None
    base, shifted = KEYS[code]
    if map_idx == 3:   # Command: QWERTY biasa agar pintasan tetap jalan
        return lambda st: (base,None)
    if map_idx == 4:   # Control: kode kontrol
        if base.isalpha():
            o = chr(ord(base)-96); return lambda st: (o,None)
        return lambda st: (base,None)
    if map_idx == 2:   # Option
        if base in OPT_L: return cons_rule(OPT_L[base])
        if base.isdigit(): return lambda st: (base,None)
        return lambda st: (base,None)
    if map_idx == 1:   # Shift
        if shifted in SHIFT_L: return cons_rule(SHIFT_L[shifted])
        if shifted == 'E': return vowel_rule('taling')
        if base in SHIFT_PUNCT: return lambda st: (SHIFT_PUNCT[base],None)
        if base.isalpha(): return rule_for(0, code)
        return lambda st: (shifted,None)
    # map 0 default
    if base in CONS: return cons_rule(CONS[base])
    if base in 'aiuo': return vowel_rule(base)
    if base == 'e': return vowel_rule('pepet')
    if base == 'n': return lambda st: ('','N')
    if base.isdigit(): return lambda st: (HINDI[int(base)],None)
    if base in PUNCT: return lambda st: (PUNCT[base],None)
    return lambda st: (base,None)

def n_state_rule(map_idx, code):
    """Dalam state N (setelah 'n'): g -> ڠ, y -> ۑ, selain itu ن + hasil biasa."""
    if map_idx == 0 and code in KEYS:
        b = KEYS[code][0]
        if b == 'g': return lambda st: ('ڠ','M')
        if b == 'y': return lambda st: ('ۑ','M')
    r = rule_for(map_idx, code)
    if r is None: return None
    def f(st):
        o, nx = r('M')
        return ('ن'+o, nx)
    return f

def esc(s):
    return ''.join(c if (0x20<=ord(c)<0x7f and c not in '&<>"\'') else '&#x%04X;'%ord(c) for c in s)

def build():
    maps = [0,1,2,3,4]
    actions = {}   # signature -> id
    action_xml = []
    keymaps = {m:[] for m in maps}
    all_codes = sorted(set(KEYS)|set(SPECIAL)|set(KEYPAD))
    for m in maps:
        for code in all_codes:
            r = rule_for(m, code)
            if r is None: continue
            whens = []
            for st in STATES:
                if st=='N':
                    nr = n_state_rule(m, code) or r
                    o,nx = nr('M')
                    # nr sudah menambah ن bila perlu
                    o,nx = nr('N')
                else:
                    o,nx = r(st)
                whens.append((st,o,nx))
            sig = tuple(whens)
            if sig not in actions:
                aid = 'a%d'%len(actions)
                actions[sig]=aid
                lines = ['    <action id="%s">'%aid]
                for st,o,nx in whens:
                    attrs = 'state="%s"'%st
                    if o!='' : attrs += ' output="%s"'%esc(o)
                    if nx: attrs += ' next="%s"'%nx
                    lines.append('      <when %s/>'%attrs)
                lines.append('    </action>')
                action_xml.append('\n'.join(lines))
            keymaps[m].append('      <key code="%d" action="%s"/>'%(code,actions[sig]))
    out = ['<?xml version="1.1" encoding="UTF-8"?>',
      '<!DOCTYPE keyboard SYSTEM "file://localhost/System/Library/DTDs/KeyboardLayout.dtd">',
      '<keyboard group="126" id="-18000" name="%s" maxout="4">'%NAME,
      '  <layouts>',
      '    <layout first="0" last="17" modifiers="mods" mapSet="ANSI"/>',
      '    <layout first="18" last="255" modifiers="mods" mapSet="ANSI"/>',
      '  </layouts>',
      '  <modifierMap id="mods" defaultIndex="0">',
      '    <keyMapSelect mapIndex="3"><modifier keys="command anyShift? caps? anyOption? control?"/></keyMapSelect>',
      '    <keyMapSelect mapIndex="4"><modifier keys="control anyShift? caps? anyOption?"/></keyMapSelect>',
      '    <keyMapSelect mapIndex="2"><modifier keys="anyOption caps? anyShift?"/></keyMapSelect>',
      '    <keyMapSelect mapIndex="1"><modifier keys="anyShift caps?"/></keyMapSelect>',
      '    <keyMapSelect mapIndex="0"><modifier keys=""/><modifier keys="caps"/></keyMapSelect>',
      '  </modifierMap>',
      '  <keyMapSet id="ANSI">']
    for m in maps:
        out.append('    <keyMap index="%d">'%m)
        out += keymaps[m]
        out.append('    </keyMap>')
    out += ['  </keyMapSet>','  <actions>']
    out += action_xml
    out += ['  </actions>','  <terminators>',
            '    <when state="N" output="&#x0646;"/>',
            '  </terminators>','</keyboard>','']
    return '\n'.join(out), {v:k for k,v in actions.items()}

PLIST = '''<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleIdentifier</key><string>%(id)s</string>
  <key>CFBundleName</key><string>%(name)s</string>
  <key>CFBundleVersion</key><string>1.0</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>CFBundlePackageType</key><string>BNDL</string>
  <key>KLInfo_%(name)s</key>
  <dict>
    <key>TISInputSourceID</key><string>%(id)s</string>
    <key>TISIntendedLanguage</key><string>ar</string>
  </dict>
</dict>
</plist>
'''

if __name__=='__main__':
    here = os.path.dirname(os.path.abspath(__file__))
    xml,_ = build()
    res = os.path.join(here, NAME+'.bundle','Contents','Resources')
    os.makedirs(res, exist_ok=True)
    open(os.path.join(res, NAME+'.keylayout'),'w',encoding='utf-8').write(xml)
    open(os.path.join(here, NAME+'.bundle','Contents','Info.plist'),'w').write(
        PLIST%dict(id=BUNDLE_ID,name=NAME))
    print('OK:', NAME+'.bundle')
