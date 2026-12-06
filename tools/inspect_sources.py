import json
import subprocess
import urllib.parse
import urllib.request

UA = {'User-Agent': 'xinzhi-catalog', 'Accept': 'application/vnd.github+json'}


def token():
    out = subprocess.run(['git', 'credential', 'fill'], input=b'protocol=https\nhost=github.com\n\n',
                         capture_output=True)
    for line in out.stdout.decode('utf-8', 'replace').splitlines():
        if line.startswith('password='):
            return line[len('password='):]
    return ''


H = dict(UA)
tk = token()
if tk:
    H['Authorization'] = 'token ' + tk

REPOS = [
    'pms67/PID',
    'Majid-Derhambakhsh/PID-Library',
    'saxbophone/pid',
    'Sensirion/embedded-sht',
    'libdriver/bmp280',
    'leech001/MPU6050',
    'gosouth/DHT22',
    'boschsensortec/BMP280_driver',
]

for repo in REPOS:
    meta = None
    try:
        with urllib.request.urlopen(urllib.request.Request(
                f'https://api.github.com/repos/{repo}', headers=H), timeout=60) as r:
            meta = json.loads(r.read())
    except Exception as e:
        print(repo, 'meta ERR', repr(e)[:80])
    branch = (meta or {}).get('default_branch', 'main')
    print('==', repo, (meta or {}).get('stargazers_count'), '★',
          ((meta or {}).get('license') or {}).get('spdx_id'), 'branch', branch)
    try:
        u = f'https://api.github.com/repos/{repo}/git/trees/{branch}?recursive=1'
        with urllib.request.urlopen(urllib.request.Request(u, headers=H), timeout=90) as r:
            tree = json.loads(r.read())
    except Exception as e:
        print('  tree ERR', repr(e)[:80])
        continue
    files = [x['path'] for x in tree.get('tree', [])
             if x['type'] == 'blob' and x['path'].lower().endswith(('.c', '.h', '.cpp', '.hpp'))]
    for f in files[:26]:
        print('   ', f)
