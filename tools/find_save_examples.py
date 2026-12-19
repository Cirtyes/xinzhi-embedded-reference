import json
import pathlib

WORK = pathlib.Path('_work')

for repo in ['STC8H8K64_Library', 'STC32G12K128_Library', 'MSPM0G3507_Library', 'RT1064_Library']:
    p = WORK / f'gitee_{repo}.json'
    if not p.exists():
        print(repo, 'NO CACHE')
        continue
    t = json.loads(p.read_text(encoding='utf-8'))['tree']
    dirs = sorted({x['path'] for x in t if x['type'] == 'tree'})
    hits = [d for d in dirs if any(k in d.lower() for k in ('eeprom', 'flash', 'save', 'nvm')) and d.count('/') <= 3]
    print('==', repo)
    for h in hits[:8]:
        print('   ', h)
