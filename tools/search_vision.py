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


def search(q, lang=None, n=6):
    qq = q + (f' language:{lang}' if lang else '')
    u = ('https://api.github.com/search/repositories?q=' + urllib.parse.quote(qq) +
         '&sort=stars&order=desc&per_page=' + str(n))
    try:
        with urllib.request.urlopen(urllib.request.Request(u, headers=H), timeout=60) as r:
            d = json.loads(r.read())
    except Exception as e:
        print('ERR', q, repr(e)[:90])
        return
    print('==', qq, 'total', d.get('total_count'))
    for it in d.get('items', []):
        lic = (it.get('license') or {}).get('spdx_id') or '?'
        print('  %6d★  %-46s %-12s %s' % (it['stargazers_count'], it['full_name'], lic,
                                          (it.get('description') or '')[:58]))


for q in ['智能车 摄像头 八邻域', '八邻域 智能车', '智能车 信标', 'smart car beacon',
          '智能车 视觉 PVC', 'smartcar camera MT9V03X', '总钻风', 'ov7725 智能车']:
    search(q)
