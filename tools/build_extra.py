"""收录社区高质量 PID 与传感器驱动（按 star 与可行性筛选）。

官方库没有通用 PID 与部分传感器驱动，这里从 GitHub 选评分最高、
可直接移植的实现；文件逐字节保存，并记录 star 数、许可证与提交号。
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

LIBS = [
    {
        'id': 'pid', 'name': 'PID 控制器', 'lib': '开源实现（C / C++）',
        'vendor': '社区开源', 'chip': '与平台无关（Cortex-M / AVR / RISC-V 均可移植）',
        'stack': '纯 C 实现，直接加入工程即可',
        'desc': '官方 SDK 不提供通用 PID 模块，这里按 star 与可移植性收录三份实现：pms67/PID（952★）、Majid/PID-Library（242★，面向 Cortex-M）、saxbophone/pid（209★，极简）。三个文件都是独立 C 实现，可直接放进任意芯片工程。',
        'topics': [
            {'topic': 'pid-pms67', 'title': 'PID（pms67）', 'repo': 'pms67/PID', 'branch': 'master',
             'dir': '', 'files': ['PID.c', 'PID.h', 'PID_Test.c'],
             'desc': 'MIT · 952★：位置式 PID，支持积分限幅与微分先行，附示例。'},
            {'topic': 'pid-majid', 'title': 'PID（Majid，面向 STM32）', 'repo': 'Majid-Derhambakhsh/PID-Library',
             'branch': 'main', 'dir': 'PID (c version)', 'files': ['pid.c', 'pid.h'],
             'desc': 'MIT · 242★：为 ARM Cortex-M 设计，结构体封装，含抗饱和。'},
            {'topic': 'pid-sax', 'title': 'PID（saxbophone，极简）', 'repo': 'saxbophone/pid', 'branch': 'master',
             'dir': 'src', 'files': ['pid.c', 'pid.h'],
             'desc': 'MIT · 209★：最小可用实现，适合逐行读懂的入门版本。'},
        ],
    },
    {
        'id': 'sensors', 'name': '传感器驱动', 'lib': '厂商 / 社区驱动',
        'vendor': 'Sensirion · LibDriver · 社区', 'chip': 'SHT3x / BMP280 / MPU6050 / DHT22',
        'stack': 'C 驱动 + I2C / 单总线，可移植到任意 MCU',
        'desc': '优先收厂商官方驱动（Sensirion 官方 embedded-sht），其余按 star 收高可行性实现：libdriver/bmp280（164★，MIT）、leech001/MPU6050（535★，含卡尔曼）、gosouth/DHT22（64★，ESP-IDF）。',
        'topics': [
            {'topic': 'sht3x', 'title': 'SHT3x 温湿度（Sensirion 官方）', 'repo': 'Sensirion/embedded-sht',
             'branch': 'master', 'dir': '',
             'files': ['sht3x/sht3x.c', 'sht3x/sht3x.h',
                       'utils/sensirion_humidity_conversion.c', 'utils/sensirion_humidity_conversion.h'],
             'desc': 'BSD-3 · 120★：厂商官方驱动，含 CRC 校验与温湿度换算。'},
            {'topic': 'bmp280', 'title': 'BMP280 气压（LibDriver）', 'repo': 'libdriver/bmp280',
             'branch': 'main', 'dir': '',
             'files': ['src/driver_bmp280.c', 'src/driver_bmp280.h',
                       'example/driver_bmp280_basic.c', 'example/driver_bmp280_basic.h'],
             'desc': 'MIT · 164★：带补偿算法与基础示例，支持 I2C/SPI。'},
            {'topic': 'mpu6050', 'title': 'MPU6050 陀螺仪（含卡尔曼）', 'repo': 'leech001/MPU6050',
             'branch': 'master', 'dir': 'Src', 'files': ['mpu6050.c', 'mpu6050.h'],
             'desc': 'GPL-3.0 · 535★：STM32 HAL 版 MPU6050 驱动，内置卡尔曼滤波姿态解算。'},
            {'topic': 'dht22', 'title': 'DHT22 温湿度（ESP-IDF）', 'repo': 'gosouth/DHT22',
             'branch': 'master', 'dir': 'main', 'files': ['DHT22.c'],
             'desc': 'Apache-2.0 · 64★：ESP-IDF 单总线驱动，时序处理完整。'},
        ],
    },
]

CANDIDATES = [
    {'cat': 'PID 控制器', 'items': [
        {'repo': 'pms67/PID', 'stars': 952, 'license': 'MIT', 'note': '位置式，代码短、可读性强'},
        {'repo': 'Majid-Derhambakhsh/PID-Library', 'stars': 242, 'license': 'MIT', 'note': '面向 Cortex-M，结构体封装'},
        {'repo': 'br3ttb/Arduino-PID-Library', 'stars': 2211, 'license': 'LGPL-2.1', 'note': '最流行，C++/Arduino 生态'},
        {'repo': 'saxbophone/pid', 'stars': 209, 'license': 'MIT', 'note': '极简 C 实现'}]},
    {'cat': '温湿度 SHT3x', 'items': [
        {'repo': 'Sensirion/embedded-sht', 'stars': 120, 'license': 'BSD-3', 'note': '厂商官方驱动'},
        {'repo': 'Risele/SHT3x', 'stars': 75, 'license': 'GPL-3.0', 'note': 'Arduino 封装'},
        {'repo': 'wemos/WEMOS_SHT3x_Arduino_Library', 'stars': 48, 'license': '未知', 'note': 'Arduino 封装'}]},
    {'cat': '气压 BMP280', 'items': [
        {'repo': 'libdriver/bmp280', 'stars': 164, 'license': 'MIT', 'note': '完整驱动 + 补偿算法'},
        {'repo': 'ciastkolog/BMP280_STM32', 'stars': 89, 'license': '未知', 'note': 'STM32 HAL 版'},
        {'repo': 'BOSCHSENSORTEC/BMP280_driver', 'stars': 0, 'license': 'BSD-3', 'note': '博世官方（仓库已不可访问）'}]},
    {'cat': '陀螺仪 MPU6050', 'items': [
        {'repo': 'leech001/MPU6050', 'stars': 535, 'license': 'GPL-3.0', 'note': 'STM32 HAL + 卡尔曼'},
        {'repo': 'libdriver/mpu6050', 'stars': 432, 'license': 'MIT', 'note': '通用 C 驱动'},
        {'repo': 'jrowberg/i2cdevlib', 'stars': 1500, 'license': 'MIT', 'note': 'I2Cdev 全家桶'}]},
    {'cat': '温湿度 DHT22', 'items': [
        {'repo': 'gosouth/DHT22', 'stars': 64, 'license': 'Apache-2.0', 'note': 'ESP-IDF 单总线'},
        {'repo': 'adafruit/DHT-sensor-library', 'stars': 1000, 'license': 'MIT', 'note': 'Arduino 生态最常用'},
        {'repo': 'nkolban/esp32-snippets', 'stars': 2000, 'license': 'Apache-2.0', 'note': 'ESP32 代码合集'}]},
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
    url = f'https://raw.githubusercontent.com/{repo}/{commit}/{urllib.parse.quote(path)}'
    for _ in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90) as r:
                return r.read()
        except Exception:
            pass
    raise RuntimeError('raw failed: ' + url)


def text_of(blob):
    for enc in ('utf-8', 'gb18030'):
        try:
            return blob.decode(enc), enc
        except UnicodeDecodeError:
            continue
    return blob.decode('latin-1'), 'latin-1'


def main():
    out_targets = []
    for lib in LIBS:
        examples = []
        for tp in lib['topics']:
            repo, branch = tp['repo'], tp['branch']
            meta = api(f'https://api.github.com/repos/{repo}')
            commit = api(f'https://api.github.com/repos/{repo}/commits/{branch}')['sha']
            stars = meta.get('stargazers_count', 0)
            lic = ((meta.get('license') or {}).get('spdx_id') or '?')

            files_out = []
            for rel in tp['files']:
                path = (tp['dir'] + '/' + rel) if tp['dir'] else rel
                blob = raw(repo, commit, path)
                name = rel.replace('/', '__')
                dest = EX / lib['id'] / tp['topic']
                dest.mkdir(parents=True, exist_ok=True)
                (dest / name).write_bytes(blob)
                txt, enc = text_of(blob)
                files_out.append({
                    'name': name, 'rel': rel, 'path': f"examples/{lib['id']}/{tp['topic']}/{name}",
                    'upstream_path': path,
                    'url': f'https://raw.githubusercontent.com/{repo}/{commit}/{urllib.parse.quote(path)}',
                    'blob_url': f'https://github.com/{repo}/blob/{commit}/{urllib.parse.quote(path)}',
                    'bytes': len(blob), 'sha256': hashlib.sha256(blob).hexdigest(),
                    'text': txt,
                })
                print('   +', lib['id'], tp['topic'], name, len(blob))

            examples.append({
                'topic': tp['topic'], 'title': tp['title'], 'desc': tp['desc'],
                'project_path': tp['dir'] or '.', 'repo': repo, 'commit': commit,
                'stars': stars, 'license': lic,
                'project_url': f'https://github.com/{repo}/tree/{commit}/{urllib.parse.quote(tp["dir"])}' if tp['dir'] else f'https://github.com/{repo}',
                'note': f'来源 {repo}（{stars}★，{lic}），文件逐字节保存。',
                'tree': [], 'files': files_out,
            })
        out_targets.append({**{k: lib[k] for k in ('id', 'name', 'lib', 'vendor', 'chip', 'stack', 'desc')},
                            'examples': examples})

    (DATA / 'extra.json').write_text(
        json.dumps({'targets': out_targets, 'candidates': CANDIDATES}, ensure_ascii=False, indent=1),
        encoding='utf-8')
    print('targets', len(out_targets),
          'examples', sum(len(t['examples']) for t in out_targets))


if __name__ == '__main__':
    main()
