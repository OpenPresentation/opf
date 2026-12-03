import json, glob, re, collections
ROOT = 'C:/opf-work/decks-study'
OUT = ROOT + '/out2/fonts/'
WORDS = {'thin':100,'hairline':100,'extralight':200,'ultralight':200,'featherweight':200,'light':300,'book':400,'regular':400,'roman':400,
 'medium':500,'mittel':500,'semibold':600,'semi':600,'demibold':600,'bold':700,'fett':700,'extrabold':800,'black':900,'heavy':900}
ICON = ('materialsymbols','materialicons','fontawesome')
def key(s): return re.sub(r'[^a-z0-9]','',s.lower())
def split_name(raw):
    n = raw.split('|',1)[0]
    n = re.sub(r'^[A-Z]{6}\+','',n)
    if '-' in n: fam, suf = n.split('-',1)
    else:
        fam, suf = n, ''
        m = re.match(r'^(.*?)((?:Extra|Ultra|Semi|Demi)?(?:Thin|Light|Book|Regular|Medium|Bold|Black|Heavy)(?:Italic)?)$', n)
        if m and m.group(1): fam, suf = m.group(1), m.group(2)
    fam = re.sub(r'\d+pt$','',fam); fam = re.sub(r'(?<=[a-z])\d+\.\d+$','',fam); fam = re.sub(r'Variable$','',fam)
    if fam == 'ProximaNovaA': fam = 'ProximaNova'
    italic = suf.endswith('Italic') or (suf.endswith('It') and suf != 'Semi') or suf.endswith('Oblique')
    s = re.sub(r'(Italic|Oblique)$','',suf)
    if s.endswith('It') and s!='It' : s = s[:-2]
    if s=='It': s=''
    w = WORDS.get(s.lower(), 400 if s=='' else None)
    return fam, w, italic
def pretty(f):
    p = re.sub(r'(?<=[a-z])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])|(?<=[A-Za-z])(?=\d)',' ',f)
    return {'Dm Sans':'DM Sans'}.get(p,p)
def normkey(k): return re.sub(r'\d+pt$','',{'proximanovaa':'proximanova'}.get(k,k))

decks=[]
for f in sorted(glob.glob(ROOT+'/out2/inventory/part-0*.json')): decks += json.load(open(f,encoding='utf-8'))['decks']
ids={m['id'] for m in json.load(open(ROOT+'/private/mapping.json',encoding='utf-8'))}
D=lambda: collections.defaultdict(set)
fam_all=D(); fam_t0=D(); fam_w=collections.defaultdict(D); fam_wit=collections.defaultdict(set)
fam_disp={}; fam_raw=collections.defaultdict(set); icons=D(); deck_chars={}; deck_famset={}
for d in decks:
    did=d['file'].split('.')[0]; assert did in ids
    deck_famset[did]=set()
    for raw in d['fonts_pages']:
        fam,w,it=split_name(raw)
        if fam=='false': continue
        k=key(fam)
        if any(k.startswith(i) for i in ICON): icons[pretty(fam)].add(did); continue
        t3='Type3' in raw
        fam_all[k].add(did); fam_disp[k]=pretty(fam); fam_raw[k].add(raw.split('|')[0])
        if not t3: fam_t0[k].add(did)
        fam_w[k][w].add(did)
        if it: fam_wit[k].add(did)
        deck_famset[did].add(k)
    c=collections.Counter()
    for s in d['slides']:
        for fw,n in s['chars_by_font'].items():
            if fw.startswith('Type3') or fw.startswith('false'): continue
            fam=re.sub(r'\s+\d+(\s+italic)?$','',fw)
            fam=split_name(fam.replace(' ',''))[0]
            k=key(fam)
            if k=='sourcesans': k='sourcesanspro'
            if any(k.startswith(i) for i in ICON): continue
            c[normkey(k)]+=n
    deck_chars[did]=c
missing={k for c in deck_chars.values() for k in c if k not in fam_all}

# OPF
FS=ROOT+'/opf-src/packages/gallery/catalog/font-schemes/'
schemes=[]
for f in sorted(glob.glob(FS+'*.json')):
    if f.endswith('index.json'): continue
    s=json.load(open(f,encoding='utf-8')); schemes.append(s)
fam_schemes=collections.defaultdict(list)
for s in schemes:
    for role in ('major','minor'):
        fam_schemes[key(s[role])].append((s['id'],role))
latin=[s for s in schemes if s['scriptGroup']=='latin']

PACKS = { # key -> (pack, weights, license, note)
 'roboto':('peer @expo-google-fonts/roboto 0.4.3','100-900 (+italics)','MIT AND OFL-1.1 (package.json of installed peer)'),
 'robotomono':('peer @expo-google-fonts/roboto-mono 0.4.2','100-700','MIT AND OFL-1.1 (installed peer package.json)'),
 'arimo':('peer @expo-google-fonts/arimo 0.4.3','400,500,600,700','MIT AND OFL-1.1 (installed peer package.json)'),
 'carlito':('render/fonts/carlito','400,700','OFL-1.1 (OFL.txt; font-policy.json)'),
 'montserrat':('render/fonts/montserrat','400,700,900','OFL-1.1 (PROVENANCE.json)'),
 'playfairdisplay':('render/fonts/playfair-display','400,700','OFL-1.1 (PROVENANCE.json)'),
 'raleway':('render/fonts/raleway','400,700','OFL-1.1 (PROVENANCE.json)'),
 'poppins':('render/fonts/poppins','400,700','OFL-1.1 (PROVENANCE.json)'),
 'worksans':('render/fonts/work-sans','400,700','OFL-1.1 (PROVENANCE.json)'),
 'opensans':('render/fonts/open-sans','400,700','OFL-1.1 (PROVENANCE.json)'),
 'lora':('render/fonts/lora','400,700','OFL-1.1 (PROVENANCE.json)'),
 'ebgaramond':('render/fonts/eb-garamond','400,700','OFL-1.1 (PROVENANCE.json)'),
 'anton':('render/fonts/anton','400','OFL-1.1 (PROVENANCE.json)'),
 'bebasneue':('render/fonts/bebas-neue','400 (single cut; dataset "Bold" is the same face)','OFL-1.1 (PROVENANCE.json)'),
 'notoserif':None,
}
# Source Sans Pro maps to Source Sans 3
ALIAS={'sourcesanspro':('Source Sans 3 (renamed successor of Source Sans Pro)','render/fonts/source-sans-3','400,700','OFL-1.1 (PROVENANCE.json; reserved name "Source")')}
NOTBUNDLED = { # key -> (inferred license, closest bundled permissive alternative, note)
 'lato':('OFL-1.1','Carlito (Lato-derived design, OFL-1.1, 400/700); Open Sans','Carlito is drawn from Lato; font-compatibility.js lists Lato only as an optional look-alike'),
 'dmsans':('OFL-1.1','Figtree (400/700); Red Hat Text',''),
 'inter':('OFL-1.1','Intos (Inter-derived outlines, OFL-1.1, 400/700, bundled); Roboto','font-policy.json: Intos is metric-compatible with Aptos using Inter outlines'),
 'spacemono':('OFL-1.1','Roboto Mono (peer, 100-700)',''),
 'epilogue':('OFL-1.1','Work Sans; Red Hat Display (300/400/600/700)',''),
 'robotoslab':('Apache-2.0','Bitter (OFL-1.1, 400/700)','font-compatibility.js uses Roboto Slab as optional look-alike for Rockwell'),
 'hostgrotesk':('OFL-1.1','Figtree; Red Hat Display',''),
 'manrope':('OFL-1.1','Figtree; Red Hat Display',''),
 'sora':('OFL-1.1','Red Hat Display; Figtree',''),
 'spacegrotesk':('OFL-1.1','Red Hat Display; Figtree',''),
 'eucidcirculara':None,
 'euclidcirculara':('proprietary (Swiss Typefaces), not open','Figtree; Red Hat Text',''),
 'funneldisplay':('OFL-1.1','Figtree; Work Sans',''),
 'jost':('OFL-1.1','Figtree; Work Sans; Montserrat',''),
 'schibstedgrotesk':('OFL-1.1','Figtree; Work Sans',''),
 'satoshi':('Fontshare ITF Free Font License (not one of OFL/Apache/MIT/UFL)','Red Hat Display; Figtree',''),
 'geist':('OFL-1.1','Figtree; Roboto',''),
 'bricolagegrotesque':('OFL-1.1','Red Hat Display; Work Sans',''),
 'cormorant':('OFL-1.1','EB Garamond (400/700)',''),
 'dmmono':('OFL-1.1','Roboto Mono (peer)',''),
 'googlesansflex':('OFL-1.1','Figtree; Roboto',''),
 'gotham':('proprietary (Hoefler&Co.)','Montserrat; Red Hat Display',''),
 'lekton':('OFL-1.1','Roboto Mono (peer)',''),
 'monasans':('OFL-1.1','Red Hat Display; Figtree',''),
 'nunitosans':('OFL-1.1','Figtree; Work Sans',''),
 'orelegaone':('OFL-1.1','Anton (display); Bitter',''),
 'quicksand':('OFL-1.1','Poppins; Figtree',''),
 'radiocanadabig':('OFL-1.1','Figtree; Work Sans',''),
 'recoleta':('proprietary (Latinotype), commercial','Lora; Playfair Display',''),
 'liberationsans':('OFL-1.1 (font-policy.json lists Liberation Sans as open, OFL-1.1)','Arimo (peer, metric-compatible; policy replacement)','not bundled itself; policy replacement is Arimo'),
 'cabinetgrotesk':('Fontshare ITF Free Font License (inferred)','Red Hat Display; Figtree',''),
 'futurabt':('proprietary (Bitstream/Monotype)','Montserrat; Poppins',''),
 'myriadpro':('proprietary (Adobe)','Source Sans 3 (400/700, same designer lineage); Open Sans',''),
 'proximanova':('proprietary (Mark Simonson Studio)','Montserrat; Figtree',''),
 'apercupro':('proprietary (Colophon)','Figtree; Work Sans',''),
 'frick':('unknown (a foundry face; not verified)','Figtree',''),
 'ltsuperiormono':('proprietary (Lineto)','Roboto Mono (peer)',''),
}
SOURCE_LICENSE_FILE={'liberationsans':'opf-src/spec/reference/font-policy.json'}
top=sorted(fam_all,key=lambda k:(-len(fam_all[k]),k))
def bundled(k):
    if k in PACKS and PACKS[k]: return PACKS[k][0],PACKS[k][1],PACKS[k][2],'itself'
    if k in ALIAS: a=ALIAS[k]; return a[1],a[2],a[3],a[0]
    return None
rows=[]
for i,k in enumerate(top):
    b=bundled(k); nb=NOTBUNDLED.get(k)
    r={'rank':i+1,'family':fam_disp[k],'key':k,'decks_all_named':len(fam_all[k]),'decks_type0_only':len(fam_t0[k]),
       'decks_by_weight':{str(w):len(v) for w,v in sorted(fam_w[k].items())},'decks_with_italic':len(fam_wit[k]),
       'weights_used':sorted(fam_w[k]),'raw_names':sorted(fam_raw[k]),
       'bundled':bool(b),'schemes':[f'{a}:{r_}' for a,r_ in fam_schemes.get(k,[])]}
    if b: r.update(pack=b[0],bundled_weights=b[1],license=b[2],license_status='verified in OPF records',alternative=b[3])
    elif nb: r.update(pack=None,license=nb[0],license_status='unverified (inferred); no license file in opf-src or installed packages',alternative=nb[1],note=nb[2])
    else: r.update(pack=None,license='unverified',license_status='unverified; license not inferred',alternative=None)
    rows.append(r)
# pairings
pair_rows={}
fallback=[]
pairs=collections.Counter(); pair_decks=collections.defaultdict(list)
for did,c in sorted(deck_chars.items()):
    tops=[k for k,_ in c.most_common(2)]
    if not tops:
        tops=sorted(deck_famset[did]); fallback.append(did)
    p=tuple(sorted(tops))
    pairs[p]+=1; pair_decks[p].append(did)
def scheme_for(p):
    exact=[s['id'] for s in latin if {key(s['major']),key(s['minor'])}==set(p)]
    return exact
pj=[]
for p,n in pairs.most_common():
    ex=scheme_for(p)
    per=[{'family':fam_disp.get(k,k),'any_scheme':[a for a,_ in fam_schemes.get(k,[])],'bundled':bool(bundled(k))} for k in p]
    pj.append({'pair':[fam_disp.get(k,k) for k in p],'decks':n,'exact_scheme':ex,'members':per,'deck_ids':pair_decks[p]})
Bk=lambda k: bool(bundled(k))
summary={
 'decks':len(decks),'families_all_named':len(top),'families_type0_only':sum(1 for k in top if fam_t0[k]),
 'icon_fonts':{k:len(v) for k,v in icons.items()},
 'top40_bundled':sum(1 for r in rows[:40] if r['bundled']),
 'top40_decks_covering_bundled_union':len(set().union(*[fam_all[r['key']] for r in rows[:40] if r['bundled']])),
 'pairs_total':len(pj),'decks_in_pairs_with_exact_scheme':sum(p['decks'] for p in pj if p['exact_scheme']),
 'decks_one_family_only':sum(p['decks'] for p in pj if len(p['pair'])==1),'decks_pair_from_embedded_names_fallback':len(fallback),'decks_pair_from_embedded_names_fallback_ids':fallback,
 'chars_keys_not_in_family_list':sorted(missing)[:20],
}
json.dump({'summary':summary,'families':rows,'pairings':pj,'schemes_latin':[{'id':s['id'],'major':s['major'],'minor':s['minor'],'type':s['type']} for s in latin],
           'schemes_all_count':len(schemes)},open(OUT+'fonts.json','w',encoding='utf-8'),indent=1,ensure_ascii=False)

# markdown
L=[]
L.append('# Fonts in the 200 decks vs OPF 0.37.1\n')
L.append('Sources: `out2/inventory/part-0*.json` (`fonts_pages`, `chars_by_font`), OPF 0.37.1 source (`packages/render/fonts/*/PROVENANCE.json`, `OFL.txt`, `@expo-google-fonts/*` peers in `packages/render/package.json` and the installed packages, `packages/gallery/catalog/font-schemes/`, `spec/reference/font-policy.json`). Script: `tools2/fonts_study.py`.\n')
L.append('**Counting rule.** Embedded names were normalized to families (subset prefix, weight/style suffix, `NNpt` optical-size tag and `Variable` removed; `ProximaNovaA` merged into Proxima Nova). The inventory marks many named fonts as `Type3|emb` (for example Satoshi, Geist, Myriad Pro, Funnel Display, Bebas Neue, all Material Symbols). The task said to ignore Type3 entries; because a Type3 entry still names the family (dropping them would erase Satoshi, Geist and others that decks really use), the tables give both: **Decks** counts every named family, **Type0 only** counts decks where at least one face of the family is a Type0/TrueType-style entry. One entry named `false` (one deck) is dropped. Weights are from the name suffix (Book=400, Medium=500, SemiBold/Demi=600, Bold=700, ExtraBold=800, Black/Heavy=900); the count is decks using that weight.\n')
L.append(f"Result: {len(top)} text families in {len(decks)} decks ({summary['families_type0_only']} with a Type0 entry). 'Kind' labels are my reading of the design, not measured.\n")
L.append('## 1. Icon fonts (separate)\n')
for k,v in icons.items(): L.append(f'- {k}: {len(v)} decks (all Type3 entries). Not a text family; OPF ships its own SVG icons (no icon font needed).')
L.append('- Emoji/CJK/system fallbacks among text families: Noto Color Emoji (1 deck; OPF peer `noto-color-emoji`), Noto Sans CJK jp (1 deck; closest OPF peer Noto Sans JP), Liberation Sans (1), Lucida Grande (1).\n')
L.append('## 2. Top 40 families\n')
L.append('Bundled = vendored in `packages/render/fonts` or a peer package of `@openpresentation/opf-render` 0.37.1. License column: "verified" = a record in ROOT/opf-src or installed packages says it; "inferred" = no file here says it, my belief only.\n')
L.append('| # | Family | Decks | Type0 only | Weights used (decks) | Bundled in 0.37.1 | Pack, weights | License | Closest bundled permissive alternative |')
L.append('|---:|---|---:|---:|---|---|---|---|---|')
for r in rows[:40]:
    w=', '.join(f'{k}:{v}' for k,v in r['decks_by_weight'].items())
    if r['bundled']:
        L.append(f"| {r['rank']} | {r['family']} | {r['decks_all_named']} | {r['decks_type0_only']} | {w} | yes | {r['pack']}; {r['bundled_weights']} | {r['license']} (verified) | {r['alternative'] if r['alternative']!='itself' else 'itself'} |")
    else:
        L.append(f"| {r['rank']} | {r['family']} | {r['decks_all_named']} | {r['decks_type0_only']} | {w} | no | - | {r['license']} (inferred, unverified) | {r['alternative'] or 'none named'} |")
L.append('')
L.append('Notes:')
L.append('- OPF drawn weights are 400 and 700 for almost every pack (Montserrat adds 900; Red Hat Display 300/400/600/700; the Roboto peers 100-900). Medium (500) and SemiBold (600) cuts used by the dataset (DM Sans, Inter, Montserrat, Raleway, Epilogue, Manrope, Sora and others) have no bundled face except through Roboto or Red Hat Display.')
L.append('- Source Sans Pro (42 decks) is bundled only as Source Sans 3, its renamed successor: 400/700 are there, but the dataset also uses SemiBold (18 decks), Black (11) and Light (2).')
L.append('- Bebas Neue is one cut; the dataset name "BebasNeueBold" is the same design.')
L.append('- Inter: not bundled, but the Intos pack (OFL-1.1, Inter-derived outlines, with Display, Narrow and Serif siblings) is the nearest bundled face.')
L.append('- Satoshi, Euclid Circular A, Gotham, Recoleta: not under OPF-accepted licenses (inferred); decks use them but OPF must not bundle them.')
L.append('')
L.append('### Families ranked 41 and beyond\n')
L.append('| # | Family | Decks | Bundled |'); L.append('|---:|---|---:|---|')
for r in rows[40:]: L.append(f"| {r['rank']} | {r['family']} | {r['decks_all_named']} | {'yes' if r['bundled'] else 'no'} |")
L.append('')
L.append('## 3. OPF font schemes\n')
L.append(f"{len(schemes)} font-scheme records, {len(latin)} Latin. Families (of any script group) that appear as `major` or `minor`, among the dataset families:\n")
L.append('| Dataset family | Schemes naming it (id:role) |'); L.append('|---|---|')
for r in rows:
    if r['schemes']: L.append(f"| {r['family']} | {', '.join(r['schemes'])} |")
L.append('')
L.append('Latin schemes (major / minor):\n')
L.append('| id | major | minor |'); L.append('|---|---|---|')
for s in latin: L.append(f"| {s['id']} | {s['major']} | {s['minor']} |")
L.append('')
L.append('Dataset top-40 families used by no scheme record at all: '+', '.join(r['family'] for r in rows[:40] if not r['schemes'])+'.\n')
L.append('## 4. Pairings (two most-used families per deck by character count)\n')
L.append("Method: per deck (183 decks), sum `chars_by_font` over slides by family (icon fonts excluded), take the two largest; decks with one family are single-family. Decks whose text is outlined or in unnamed Type3 programs have no usable `chars_by_font`; for those the pair is the set of embedded named families (can be longer than two), flagged in fonts.json (`decks_pair_from_embedded_names_fallback_ids`). 'Exact scheme' = a Latin scheme record whose major/minor set equals the pair (for a single family, major=minor=that family or a scheme using it for both).\n")
L.append('| Pair (unordered) | Decks | Exact OPF scheme | Both bundled | Either in any scheme |'); L.append('|---|---:|---|---|---|')
for p in pj:
    if p['decks']>=2:
        both=all(m['bundled'] for m in p['members'])
        anys=', '.join(f"{m['family']}:{'/'.join(m['any_scheme']) or '-'}" for m in p['members'])
        L.append(f"| {' + '.join(p['pair'])} | {p['decks']} | {', '.join(p['exact_scheme']) or 'none'} | {'yes' if both else 'no'} | {anys} |")
single=[p for p in pj if len(p['pair'])==1]
L.append(f"\nPairs seen once ({sum(1 for p in pj if p['decks']==1)} distinct) are in fonts.json. Decks with a single family: {sum(p['decks'] for p in single)}.")
L.append(f"Decks whose pair (or single family) has an exact Latin scheme: {summary['decks_in_pairs_with_exact_scheme']} of {len(decks)}.")
open(OUT+'fonts.md','w',encoding='utf-8').write('\n'.join(L)+'\n')
print(json.dumps(summary,indent=1))
for p in pj[:25]: print(p['decks'],p['pair'],p['exact_scheme'])
for r in rows[:40]: print(r['rank'],r['family'],r['decks_all_named'],r['decks_type0_only'],r['bundled'],r['schemes'][:3], r.get('license')[:30])
