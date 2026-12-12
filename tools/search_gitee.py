import json
import urllib.parse
import urllib.request

UA = {'User-Agent': 'Mozilla/5.0 Chrome/120'}


def gitee(q, n=8):
    u = ('https://gitee.com/api/v5/search/repositories?q=' + urllib.parse.quote(q) +
         '&sort=stars_count&order=desc&per_page=' + str(n))
    try:
        with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60) as r:
            d = json.loads(r.read())
    except Exception as e:
        print('ERR', q, repr(e)[:100])
        return
    print('==', q, len(d))
    for it in d:
        print('  %5s★  %-42s %s' % (it.get('stargazers_count'), it.get('full_name'),
                                    (it.get('description') or '')[:52]))


for q in ['八邻域', '智能车 视觉', '信标 智能车', '智能车 PVC', 'MT9V03X', '总钻风']:
    gitee(q)
