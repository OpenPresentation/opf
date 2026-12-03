import json,sys
d=json.load(open(sys.argv[1]))
for deck in d['decks']:
  if deck['deck']!=sys.argv[2]: continue
  for sl in deck['slides']:
    if str(sl['index']) not in sys.argv[3].split(','): continue
    print('slide',sl['index'],'title',sl['title'],'bg',sl['bg'],sl['bg_share'],'lum',sl['bg_lum'],'dark',sl['dark'],'empty',sl['empty_share_boxes'],sl['empty_share_raster'],'pics',sl['pictures'], 'obj', sl['objects'])
    rs=sl['runs']; print(' margins L', min(r['box'][0] for r in rs), 'R', 960-max(r['box'][2] for r in rs), 'T', min(r['box'][1] for r in rs), 'B', 540-max(r['box'][3] for r in rs))
    for r in rs[:40]: print('  ', r['size'], r['family'], r['weight'], r['color'], 'bg', r['bg'], 'c', r['contrast'], r['contrast_raster'], r['box'], r['tracking'], r['upper'])
    print(' palette', sl['raster_palette'], 'text', sl['text_colors'])
