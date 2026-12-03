"""Deck-level design.variant and per-slide variants: source deck vs imported deck.
Usage: n_variant.py <src file> <imported file>"""
import json, sys
def load(p):
    if p.endswith(('.yaml', '.yml')):
        return None
    return json.load(open(p, encoding='utf8'))
a, b = load(sys.argv[1]), load(sys.argv[2])
if a is None:
    print('yaml source, skipped'); sys.exit()
sv = lambda d: [((s.get('design') or {}).get('variant')) for s in d['slides']]
print('deck', (a.get('design') or {}).get('variant'), '->', (b.get('design') or {}).get('variant'), '| background', (a.get('design') or {}).get('background'), '->', (b.get('design') or {}).get('background'))
print('slides', sv(a), '->', sv(b))
