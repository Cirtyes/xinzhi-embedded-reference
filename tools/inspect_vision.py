import json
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

REPOS = [
    'xiayu2020/SmartCarBaseCameraByXiayu',
    'dxbsw/Balanced_Beacon_Smart_Car',
    'wwumingxu/PVC-Simulator',
    'tmac8686/STM32F4_Image_Processing',
    'bigandstone/SmartCar-Line-Following-RT1064',
    'hao-yue-1/SmartCar',
]

for repo in REPOS:
    try:
        meta = json.loads(urllib.request.urlopen(
            urllib.request.Request(f'https://api.github.com/repos/{repo}', headers=H), timeout=60).read())
        branch = meta.get('default_branch', 'main')
        tree = json.loads(urllib.request.urlopen(
            urllib.request.Request(f'https://api.github.com/repos/{repo}/git/trees/{branch}?recursive=1',
                                   headers=H), timeout=90).read())
    except Exception as e:
        print(repo, 'ERR', repr(e)[:90])
        continue
    files = [x['path'] for x in tree.get('tree', []) if x['type'] == 'blob']
    print('==', repo, meta.get('stargazers_count'), '★', len(files), 'files, branch', branch)
    keep = [f for f in files if f.lower().endswith(('.c', '.h', '.py', '.cpp'))]
    for f in keep[:18]:
        print('   ', f)
