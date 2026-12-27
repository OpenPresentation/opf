# Variants of chart-type-sampler.pptx: ways to write the text of new chart types so that it follows the background style.
import re, sys, os, zipfile
SRC, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)
FILL = '<a:solidFill><a:srgbClr val="29343C"/></a:solidFill>'; TX1 = '<a:solidFill><a:schemeClr val="tx1"/></a:solidFill>'
REF = '<a:srgbClr val="29343C"/>'; RTX1 = '<a:schemeClr val="tx1"/>'
MAP = '<cx:clrMapOvr bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>'
none = lambda s: s.replace(FILL, ''); tx1 = lambda s: s.replace(FILL, TX1); same = lambda s: s
withmap = lambda s: s.replace('</cx:chartSpace>', MAP + '</cx:chartSpace>')
notx = lambda s: re.sub(r'<cx:txPr>(?:(?!</cx:txPr>).)*?29343C.*?</cx:txPr>', '', s, flags=re.S)
style_tx1 = lambda s: s.replace(FILL, TX1).replace(REF, RTX1)
style_none = lambda s: s.replace(FILL, '').replace(REF, '')
lines = lambda s: s.replace('<a:schemeClr val="dk1">', '<a:schemeClr val="tx1">').replace('<a:schemeClr val="dk2">', '<a:schemeClr val="tx2">').replace('<a:srgbClr val="097D65"/>', '<a:schemeClr val="accent1"/>')
V = {  # name: (chart part, style part or None to drop the style and color parts)
 'a-no-color': (none, same), 'b-tx1': (tx1, same), 'c-tx1-with-map': (lambda s: withmap(tx1(s)), same),
 'd-no-color-style-tx1': (none, style_tx1), 'e-tx1-style-tx1': (tx1, style_tx1), 'f-no-txpr-style-tx1': (notx, style_tx1),
 'g-no-color-no-style': (none, None), 'h-no-color-style-no-color': (none, style_none), 'i-tx1-no-style': (tx1, None),
 'j-tx1-style-tx1-with-map': (lambda s: withmap(tx1(s)), style_tx1), 'k-e-plus-lines-fills': (lambda s: lines(tx1(s)), lambda s: lines(style_tx1(s)))}
z = zipfile.ZipFile(SRC); parts = {i.filename: z.read(i) for i in z.infolist()}
ex = [re.search(r'\d+', n)[0] for n in parts if re.fullmatch(r'ppt/charts/chartEx\d+\.xml', n)]
for name, (chart, style) in V.items():
    drop = {f'ppt/charts/{p}{n}.xml' for n in ex for p in ('style', 'colors')} if style is None else set(); n = 0
    with zipfile.ZipFile(os.path.join(OUT, name + '.pptx'), 'w', zipfile.ZIP_DEFLATED) as o:
        for f, b in parts.items():
            if f in drop: continue
            t = b
            if re.fullmatch(r'ppt/charts/chartEx\d+\.xml', f): t = chart(b.decode()).encode()
            elif style and re.fullmatch(r'ppt/charts/style\d+\.xml', f): t = style(b.decode()).encode()
            elif style is None and re.fullmatch(r'ppt/charts/_rels/chartEx\d+\.xml\.rels', f): t = re.sub(r'<Relationship [^>]*relationships/chart(?:Color)?Style"[^>]*/>', '', b.decode()).encode()
            elif style is None and f == '[Content_Types].xml': t = re.sub(r'<Override [^>]*PartName="/ppt/charts/(?:style|colors)\d+\.xml"[^>]*/>', '', b.decode()).encode()
            n += t != b; o.writestr(f, t)
    print(name, 'changed', n, 'dropped', len(drop))
