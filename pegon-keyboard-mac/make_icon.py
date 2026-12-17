#!/usr/bin/env python3
"""Buat ikon sumber input (Pegon Indonesia.icns) bergaya lencana abu-abu seperti 'Arab'."""
import io, struct, sys
from PIL import Image, ImageDraw, ImageFont
FONT='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
def render(size=1024, glyph='ڤ'):
    S=size*2
    im=Image.new('RGBA',(S,S),(0,0,0,0)); d=ImageDraw.Draw(im)
    m=int(S*0.06); d.rounded_rectangle([m,m,S-m,S-m],radius=int(S*0.22),fill=(120,120,128,255))
    f=ImageFont.truetype(FONT,int(S*0.62))
    b=d.textbbox((0,0),glyph,font=f); w,h=b[2]-b[0],b[3]-b[1]
    d.text(((S-w)/2-b[0],(S-h)/2-b[1]-S*0.02),glyph,font=f,fill=(255,255,255,255))
    return im.resize((size,size),Image.LANCZOS)
def png(im):
    b=io.BytesIO(); im.save(b,'PNG'); return b.getvalue()
big=render(1024)
chunks=b''
for tag,px in (('ic07',128),('ic08',256),('ic09',512),('ic10',1024)):
    data=png(big.resize((px,px),Image.LANCZOS)); chunks+=tag.encode()+struct.pack('>I',len(data)+8)+data
icns=b'icns'+struct.pack('>I',len(chunks)+8)+chunks
open(sys.argv[1] if len(sys.argv)>1 else 'Pegon Indonesia.icns','wb').write(icns)
big.resize((256,256),Image.LANCZOS).save('icon-preview.png')
print('ok',len(icns))
