"""SeekFree (逐飞科技) 官方开源库抓取：目录树 + 例程/驱动源码。

来源：gitee.com/seekfree 官方仓库（逐飞科技开源库），文件逐字节保存。
"""
import hashlib
import json
import pathlib
import re
import time
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
WORK = ROOT / '_work'
EX = ROOT / 'examples'
DATA = ROOT / 'data'
UA = {'User-Agent': 'Mozilla/5.0 Chrome/120'}
RAW = 'https://gitee.com/seekfree/{repo}/raw/master/{path}'

TARGETS = [
    {
        'id': 'sf-stc8h',
        'repo': 'STC8H8K64_Library',
        'topics': [
            ('led', r'^Example/1-LED Blink Demo$', None),
            ('motor', r'^Example/6-PWM Demo$', None),
            ('key', r'^Example/2-GPIO Input Demo$', None),
            ('exti', r'^Example/3-EXTI Demo$', None),
            ('pit', r'^Example/4-PIT Timer Interrupt Demo$', None),
            ('adc', r'^Example/5-ADC Demo$', None),
            ('eeprom', r'^Example/11-EEPROM Demo$', None),
            ('oled', None, ('Example/Libraries/seekfree_peripheral', ['SEEKFREE_OLED.c', 'SEEKFREE_OLED.h'])),
            ('imu', None, ('Example/Libraries/seekfree_peripheral', ['SEEKFREE_IMU963RA.c', 'SEEKFREE_IMU963RA.h'])),
        ],
    },
    {
        'id': 'sf-stc32g',
        'repo': 'STC32G12K128_Library',
        'topics': [
            ('led', r'^Example/Coreboard_Demo/E01_led_demo$', None),
            ('motor', r'^Example/Motherboard_Demo/E02_01_hip4082_double_motor_contro_demo$', None),
            ('encoder', r'^Example/Motherboard_Demo/E03_01_encoder_dir_demo$', None),
            ('imu', r'^Example/Motherboard_Demo/E05_05_imu963ra_demo$', None),
            ('flash', r'^Example/Coreboard_Demo/E08_flash_demo$', None),
        ],
    },
    {
        'id': 'sf-mspm0',
        'repo': 'MSPM0G3507_Library',
        'topics': [
            ('led', r'^Example/Coreboard_Demo/E01_gpio_demo$', None),
            ('pwm', r'^Example/Coreboard_Demo/E04_pwm_demo$', None),
            ('motor', r'^Example/Motherboard_Demo/E3_motor/E3_01_hip4082_single_motor_contro_demo$', None),
            ('oled', None, ('Example/Coreboard_Demo/libraries/zf_device', ['zf_device_oled.c', 'zf_device_oled.h'])),
            ('imu', None, ('Example/Coreboard_Demo/libraries/zf_device', ['zf_device_imu963ra.c', 'zf_device_imu963ra.h'])),
            ('flash', r'^Example/Coreboard_Demo/E08_flash_demo$', None),
        ],
    },
    {
        'id': 'sf-rt1064',
        'repo': 'RT1064_Library',
        'topics': [
            ('led', r'^Example/Coreboard_Demo/E01_gpio_demo$', None),
            ('pwm', r'^Example/Coreboard_Demo/E04_pwm_demo$', None),
            ('encoder', r'^Example/Coreboard_Demo/E07_encoder_demo$', None),
            ('imu', r'^Example/Motherboard_Demo/E4_imu/E4_02_imu660ra_demo$', None),
            ('oled', r'^Example/Motherboard_Demo/E5_display/E5_01_oled_display_demo$', None),
            ('motor', r'^Example/Motherboard_Demo/E3_motor/E3_01_hip4082_single_motor_contro_demo$', None),
            ('camera', r'^Example/Motherboard_Demo/E8_camera/E8_01_ov7725_seekfree_assistant_demo$', None),
            ('flash', r'^Example/Coreboard_Demo/E08_flash_demo$', None),
        ],
    },
    {
        'id': 'sf-tc264',
        'repo': 'TC264_Library',
        'only': ['/user/'],
        'topics': [
            ('led', r'^Example/Coreboard_Demo/E01_gpio_demo$', None),
            ('pwm', r'^Example/Coreboard_Demo/E04_pwm_demo$', None),
            ('encoder', r'^Example/Coreboard_Demo/E07_encoder_demo$', None),
            ('adc', r'^Example/Coreboard_Demo/E03_adc_demo$', None),
            ('pit', r'^Example/Coreboard_Demo/E05_pit_demo$', None),
            ('eeprom', r'^Example/Coreboard_Demo/E08_eeprom_demo$', None),
        ],
    },
]

CODE_EXT = ('.c', '.h', '.cpp')
SKIP = ('third_party',)


def tree(repo):
    cache = WORK / f'gitee_{repo}.json'
    if cache.exists():
        return [x for x in json.loads(cache.read_text(encoding='utf-8'))['tree']]
    u = f'https://gitee.com/api/v5/repos/seekfree/{repo}/git/trees/master?recursive=1'
    for _ in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=120) as r:
                d = json.loads(r.read())
            cache.write_text(json.dumps(d), encoding='utf-8')
            return d['tree']
        except Exception:
            time.sleep(3)
    raise SystemExit('tree fail ' + repo)


def fetch(repo, path):
    url = RAW.format(repo=repo, path=urllib.parse.quote(path))
    for _ in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180) as r:
                return r.read()
        except Exception:
            time.sleep(3)
    raise SystemExit('raw fail ' + path)


def text_of(blob):
    for enc in ('utf-8', 'gb18030'):
        try:
            return blob.decode(enc), enc
        except UnicodeDecodeError:
            continue
    return blob.decode('latin-1'), 'latin-1'


def main():
    out = []
    for t in TARGETS:
        repo = t['repo']
        entries = tree(repo)
        blobs = [x['path'] for x in entries if x['type'] == 'blob']
        dirs = [x['path'] for x in entries if x['type'] == 'tree']
        examples = []
        for topic, pattern, driver in t['topics']:
            if pattern:
                roots = sorted({p for p in dirs if re.match(pattern, p)})
                if not roots:
                    print('  [跳过]', t['id'], topic, '未找到例程')
                    continue
                root = roots[0]
                files = [p for p in blobs
                         if p.startswith(root + '/') and p.lower().endswith(CODE_EXT)
                         and not any(s in p for s in SKIP)]
                only = t.get('only')
                if only:
                    files = [p for p in files if any(seg in p.lower() for seg in only)]
                files.sort(key=lambda p: (
                    0 if p.lower().endswith(('/main.c', '/cpu0_main.c')) else 1, len(p)))
                tree_root, picked = root, files[:6]
            else:
                tree_root, names = driver
                picked = [p for p in blobs if p.startswith(tree_root + '/') and p.rsplit('/', 1)[-1] in names]

            if not picked:
                print('  [跳过]', t['id'], topic, '无文件')
                continue

            tree_files = [p for p in blobs if p.startswith(tree_root + '/') and not any(s in p for s in SKIP)]
            tree_files = tree_files[:180]

            files_out = []
            for p in picked:
                blob = fetch(repo, p)
                name = p.rsplit('/', 1)[-1]
                dest = EX / t['id'] / topic
                dest.mkdir(parents=True, exist_ok=True)
                (dest / name).write_bytes(blob)
                txt, enc = text_of(blob)
                rel = p[len(tree_root) + 1:] if p.startswith(tree_root + '/') else name
                files_out.append({
                    'name': name,
                    'rel': rel,
                    'path': f"examples/{t['id']}/{topic}/{name}",
                    'upstream_path': p,
                    'bytes': len(blob),
                    'sha256': hashlib.sha256(blob).hexdigest(),
                    'encoding': enc,
                    'text': txt,
                })
                print('   +', t['id'], topic, name, len(blob))

            examples.append({
                'topic': topic,
                'root': tree_root,
                'tree': [p[len(tree_root) + 1:] for p in tree_files],
                'files': files_out,
                'commit': None,
            })
        out.append({'id': t['id'], 'repo': repo, 'examples': examples})

    (DATA / 'seekfree.json').write_text(
        json.dumps({'source': 'https://gitee.com/seekfree', 'targets': out},
                   ensure_ascii=False, indent=1), encoding='utf-8')
    print('done', sum(len(t['examples']) for t in out), 'examples')


if __name__ == '__main__':
    main()
