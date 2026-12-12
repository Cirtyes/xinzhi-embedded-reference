"""智能车视觉开源代码：二值化 / 八邻域 / 信标 / PVC / 摄像头驱动。

按 star 与算法完整度从 GitHub 选取；文件逐字节保存（多为 GBK 编码）。
"""
import hashlib
import json
import pathlib
import subprocess
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
EX = ROOT / 'examples'
DATA = ROOT / 'data'
UA = {'User-Agent': 'xinzhi-catalog', 'Accept': 'application/vnd.github+json'}

MODULES = [
    {
        'topic': 'binarization', 'title': '二值化（大津法）',
        'repo': 'hao-yue-1/SmartCar', 'branch': 'main',
        'files': ['Seekfree_TC264_Opensource_Library/CODE/Binarization.c',
                  'Seekfree_TC264_Opensource_Library/CODE/Binarization.h'],
        'desc': '70★：MT9V03X 灰度图自适应二值化，大津法 + 压缩图，TC264 上约 4ms。',
    },
    {
        'topic': 'eight-neighbor', 'title': '八邻域扫线',
        'repo': 'hao-yue-1/SmartCar', 'branch': 'main',
        'files': ['Seekfree_TC264_Opensource_Library/CODE/ImageBasic.c',
                  'Seekfree_TC264_Opensource_Library/CODE/ImageBasic.h',
                  'Seekfree_TC264_Opensource_Library/CODE/ImageTack.c',
                  'Seekfree_TC264_Opensource_Library/CODE/ImageTack.h'],
        'desc': '70★：八邻域搜索提取左右边线与中线，含丢线处理与断点补线。',
    },
    {
        'topic': 'beacon', 'title': '光电信标识别',
        'repo': 'dxbsw/Balanced_Beacon_Smart_Car', 'branch': 'main',
        'files': ['APP/LQ_ImageProcess.c', 'APP/LQ_ImageProcess.h',
                  'APP/LQ_CAMERA.c', 'APP/LQ_CAMERA.h'],
        'desc': '14★：二值化 + 连通域标记，统计面积与质心定位信标灯，输出坐标与偏差。',
    },
    {
        'topic': 'pvc', 'title': 'PVC 赛道识别',
        'repo': 'wwumingxu/PVC-Simulator', 'branch': 'main',
        'files': ['gatecar-simulator/controllers/ustb/scan_lane.h',
                  'gatecar-simulator/controllers/ustb/controller.c'],
        'desc': '10★：透视图像逐行扫描赛道边线，检测圆环入口，输出期望航向。',
    },
    {
        'topic': 'ov7670', 'title': 'OV7670 摄像头驱动',
        'repo': 'tmac8686/STM32F4_Image_Processing', 'branch': 'master',
        'files': ['HARDWARE/OV7670/ov7670.c', 'HARDWARE/OV7670/ov7670.h',
                  'HARDWARE/OV7670/sccb.c', 'HARDWARE/OV7670/sccb.h'],
        'desc': '29★：STM32F4 + OV7670 采集与 SCCB 配置，可移植到其它 DCMI 平台。',
    },
]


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


def api(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=H), timeout=90) as r:
        return json.loads(r.read())


def raw(repo, commit, path):
    u = f'https://raw.githubusercontent.com/{repo}/{commit}/{urllib.parse.quote(path)}'
    for _ in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=90) as r:
                return r.read()
        except Exception:
            pass
    raise RuntimeError('raw failed ' + u)


def text_of(blob):
    for enc in ('utf-8', 'gb18030'):
        try:
            return blob.decode(enc), enc
        except UnicodeDecodeError:
            continue
    return blob.decode('latin-1'), 'latin-1'


def main():
    cache = {}
    examples = []
    for m in MODULES:
        repo, branch = m['repo'], m['branch']
        if repo not in cache:
            meta = api(f'https://api.github.com/repos/{repo}')
            commit = api(f'https://api.github.com/repos/{repo}/commits/{branch}')['sha']
            cache[repo] = (meta, commit)
        meta, commit = cache[repo]
        out_files = []
        for path in m['files']:
            blob = raw(repo, commit, path)
            name = path.rsplit('/', 1)[-1]
            dest = EX / 'vision' / m['topic']
            dest.mkdir(parents=True, exist_ok=True)
            (dest / name).write_bytes(blob)
            txt, enc = text_of(blob)
            out_files.append({
                'name': name, 'rel': name, 'path': f"examples/vision/{m['topic']}/{name}",
                'upstream_path': path,
                'url': f'https://raw.githubusercontent.com/{repo}/{commit}/{urllib.parse.quote(path)}',
                'blob_url': f'https://github.com/{repo}/blob/{commit}/{urllib.parse.quote(path)}',
                'bytes': len(blob), 'sha256': hashlib.sha256(blob).hexdigest(),
                'text': txt,
            })
            print('   +', m['topic'], name, len(blob))
        examples.append({
            'topic': m['topic'], 'title': m['title'], 'desc': m['desc'],
            'project_path': '/'.join(m['files'][0].split('/')[:-1]) or '.',
            'repo': repo, 'commit': commit,
            'stars': meta.get('stargazers_count', 0),
            'license': ((meta.get('license') or {}).get('spdx_id') or '?'),
            'project_url': f'https://github.com/{repo}',
            'note': f"来源 {repo}（{meta.get('stargazers_count', 0)}★）；原始文件多为 GBK，页面已转码显示。",
            'tree': [], 'files': out_files,
        })

    (DATA / 'vision.json').write_text(json.dumps({
        'target': {
            'id': 'vision', 'name': '机器视觉（智能车）', 'lib': '开源视觉算法',
            'vendor': '社区开源', 'chip': 'MT9V03X（总钻风）/ OV7670 / 通用摄像头',
            'stack': 'C / C++ 图像算法，可移植到 TC264、STM32、RT1064',
            'desc': '智能车竞赛最常用的视觉代码：大津法二值化、八邻域扫线、光电信标识别、PVC 赛道扫描、OV7670 驱动。',
            'examples': examples,
        }
    }, ensure_ascii=False, indent=1), encoding='utf-8')
    print('ok', len(examples))


if __name__ == '__main__':
    main()
