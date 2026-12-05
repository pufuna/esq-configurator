"""Картинки PDF с не более чем 256 цветами (снимки экрана, чертежи) — в индексированную палитру.
   Пиксели не меняются, файл меньше: 1 байт на точку вместо 3.
   python3 tools/nv/pdf_palette.py файл.pdf [...]   (нужны pikepdf и numpy)
   Вызывается из tools/nv/build_card.js после сборки инструкции."""
import sys, zlib
import numpy as np
import pikepdf
from pikepdf import Name


def palettize(src):
    pdf=pikepdf.open(src, allow_overwriting_input=True); n=0; saved=0
    for obj in pdf.objects:
        if not isinstance(obj,pikepdf.Stream) or obj.get('/Subtype')!=Name.Image: continue
        if obj.get('/Filter')!=Name.FlateDecode or obj.get('/BitsPerComponent')!=8 or '/SMask' in obj or '/DecodeParms' in obj: continue
        cs=obj.get('/ColorSpace')
        ncomp=3 if (cs==Name.DeviceRGB or (isinstance(cs,pikepdf.Array) and cs[0]==Name.ICCBased and int(cs[1].get('/N'))==3)) else 0
        if not ncomp: continue
        w,h=int(obj.Width),int(obj.Height)
        raw=obj.read_bytes(); a=np.frombuffer(raw,np.uint8).reshape(h,w,3)
        flat=(a[...,0].astype(np.uint32)<<16)|(a[...,1].astype(np.uint32)<<8)|a[...,2]
        u,inv=np.unique(flat,return_inverse=True)
        if len(u)>256: continue
        pal=np.stack([(u>>16)&255,(u>>8)&255,u&255],1).astype(np.uint8).tobytes()
        old=len(obj.read_raw_bytes())
        idx=inv.reshape(h,w).astype(np.uint8)
        data=zlib.compress(idx.tobytes(),9)
        if len(data)+len(pal)>=old: continue
        base=cs if isinstance(cs,pikepdf.Array) else Name.DeviceRGB
        obj.write(data,filter=Name.FlateDecode)
        obj.ColorSpace=pikepdf.Array([Name.Indexed,base,len(u)-1,pikepdf.String(pal)])
        n+=1; saved+=old-len(data)
    if n:
        pdf.save(src, compress_streams=True, object_stream_mode=pikepdf.ObjectStreamMode.generate)
    return n, saved


if __name__ == '__main__':
    for f in sys.argv[1:]:
        n, saved = palettize(f)
        print(f, n, 'картинок в палитру, −%d КБ' % (saved // 1024))
