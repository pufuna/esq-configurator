"""Листы готовой инструкции производителя — телом документа в оформлении образца (tools/nv/build_card.js, <meta name="body">).
   python3 tools/nv/cards/vendor_body.py исходник.pdf выход.pdf
   Убирает обложку (лист 1) и подвал производителя (линия, ELCOM STANDARD OF QUALITY, логотип, номер листа — ниже 530 pt). """
import sys, pymupdf
src = pymupdf.open(sys.argv[1])
src.delete_page(0)
for p in src:
    if any(d['rect'].y0 > 530 and d['rect'].width > 300 for d in p.get_drawings()):   # лист с подвалом
        p.add_redact_annot(pymupdf.Rect(0, 530, p.rect.width, p.rect.height))
        p.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_NONE, graphics=1, text=pymupdf.PDF_REDACT_TEXT_REMOVE)
src.save(sys.argv[2], garbage=3, deflate=True)
print(sys.argv[2], len(src), 'листов')
