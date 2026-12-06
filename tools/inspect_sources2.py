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


def tree(repo, branch='main'):
    u = f'https://api.github.com/repos/{repo}/git/trees/{branch}?recursive=1'
    with urllib.request.urlopen(urllib.request.Request(u, headers=H), timeout=90) as r:
        return json.loads(r.read())


def show(repo, branch, pattern):
    try:
        t = tree(repo, branch)
    except Exception as e:
        print(repo, 'ERR', repr(e)[:90])
        return
    hits = [x['path'] for x in t.get('tree', [])
            if x['type'] == 'blob' and pattern in x['path'].lower()]
    print('==', repo, len(t.get('tree', [])), 'entries,', len(hits), 'hits')
    for h in hits[:20]:
        print('   ', h)


show('libdriver/bmp280', 'main', 'src/')
show('boschsensortec/BMP280_driver', 'main', '.c')
