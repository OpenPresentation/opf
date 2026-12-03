import json, sys
d = json.load(sys.stdin)
print('ok', d.get('ok'))
for f in d.get('findings', []):
    print(f"{f['severity'][:4]} {f['ruleId']} {f.get('path','')} :: {f['message'][:230]}")
