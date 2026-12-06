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


TK = token()
H = dict(UA)
if TK:
    H['Authorization'] = 'token ' + TK

QUERIES = [
    ('PID 控制器 C', 'pid controller language:c'),
    ('PID 通用库', 'pid library language:cpp'),
    ('DHT 温湿度', 'dht22 language:c'),
    ('SHT3x 温湿度', 'sht3x'),
    ('BMP280 气压', 'bmp280 driver'),
    ('MPU6050 陀螺仪', 'mpu6050 language:c'),
]

for title, q in QUERIES:
    u = ('https://api.github.com/search/repositories?q=' + urllib.parse.quote(q) +
         '&sort=stars&order=desc&per_page=5')
    try:
        with urllib.request.urlopen(urllib.request.Request(u, headers=H), timeout=60) as r:
            data = json.loads(r.read())
    except Exception as e:
        print(title, 'ERR', repr(e)[:120])
        continue
    print('==', title, '(total', data.get('total_count'), ')')
    for it in data.get('items', [])[:5]:
        lic = (it.get('license') or {}).get('spdx_id') or '?'
        print('  %6d★  %-45s %-12s %s' % (it['stargazers_count'], it['full_name'], lic,
                                          (it.get('description') or '')[:60]))
