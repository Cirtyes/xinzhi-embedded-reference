import json
import pathlib
import time
import urllib.request

UA = {'User-Agent': 'Mozilla/5.0 Chrome/120'}
WORK = pathlib.Path('_work')
WORK.mkdir(exist_ok=True)


def gitee_tree(repo):
    cache = WORK / f'gitee_{repo}.json'
    if cache.exists():
        return json.loads(cache.read_text(encoding='utf-8'))['tree']
    u = f'https://gitee.com/api/v5/repos/seekfree/{repo}/git/trees/master?recursive=1'
    for _ in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=180) as r:
                d = json.loads(r.read())
            cache.write_text(json.dumps(d), encoding='utf-8')
            return d['tree']
        except Exception as e:
            print('err', repr(e)[:80], flush=True)
            time.sleep(5)
    return []


t = gitee_tree('RT1064_Library')
print('entries', len(t))
blobs = [x['path'] for x in t if x['type'] == 'blob']
dirs = [x['path'] for x in t if x['type'] == 'tree']
print('--- Coreboard examples')
for p in sorted(x for x in dirs if x.startswith('Example/Coreboard_Demo/') and x.count('/') == 2):
    print('  ', p)
print('--- Motherboard examples')
for p in sorted(x for x in dirs if x.startswith('Example/Motherboard_Demo/') and x.count('/') == 2)[:36]:
    print('  ', p)
print('--- device drivers')
for p in sorted(b for b in blobs if '/zf_device/' in b and b.endswith('.c'))[:40]:
    print('  ', p)
