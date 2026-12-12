import json
import re
import subprocess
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

REPOS = ['hao-yue-1/SmartCar', 'dxbsw/Balanced_Beacon_Smart_Car',
         'wwumingxu/PVC-Simulator', 'tmac8686/STM32F4_Image_Processing']
PAT = re.compile(r'(邻域|beacon|信标|pvc|binar|二值|image|camera|摄像头|scan|track|edge)', re.I)

for repo in REPOS:
    meta = json.loads(urllib.request.urlopen(
        urllib.request.Request(f'https://api.github.com/repos/{repo}', headers=H), timeout=60).read())
    branch = meta['default_branch']
    tree = json.loads(urllib.request.urlopen(
        urllib.request.Request(f'https://api.github.com/repos/{repo}/git/trees/{branch}?recursive=1',
                               headers=H), timeout=90).read())
    files = [x['path'] for x in tree.get('tree', []) if x['type'] == 'blob']
    hit = [f for f in files if PAT.search(f) and f.lower().endswith(('.c', '.h', '.py'))]
    print('==', repo, len(files), 'files,', len(hit), 'matches')
    for f in hit[:22]:
        print('   ', f)
