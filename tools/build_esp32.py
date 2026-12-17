"""ESP32 / ESP-IDF 官方示例抓取（GitHub espressif/esp-idf）。

目录树来自仓库真实树（blobless clone + git ls-tree），文件按提交号从 raw 下载。
"""
import hashlib
import json
import os
import pathlib
import subprocess
import time
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
WORK = ROOT / '_work' / 'esp-idf'
EX = ROOT / 'examples'
DATA = ROOT / 'data'
UA = {'User-Agent': 'EmbeddedRefCatalog'}

EXAMPLES = [
    ('led', 'examples/get-started/blink'),
    ('breath', 'examples/peripherals/ledc/ledc_fade'),
    ('pwm', 'examples/peripherals/ledc/ledc_basic'),
    ('timer', 'examples/peripherals/timer_group/gptimer'),
    ('uart', 'examples/peripherals/uart/uart_echo'),
    ('exti', 'examples/peripherals/gpio/generic_gpio'),
    ('adc', 'examples/peripherals/adc/oneshot_read'),
    ('i2c', 'examples/peripherals/i2c/i2c_basic'),
    ('oled', 'examples/peripherals/lcd/i2c_oled'),
    ('nvs', 'examples/storage/nvs/nvs_rw_value'),
]

KEEP = ('.c', '.h', 'CMakeLists.txt', 'sdkconfig.defaults')


def git(*args):
    env = dict(os.environ, GIT_CONFIG_GLOBAL='NUL', GIT_TERMINAL_PROMPT='0')
    out = subprocess.run(['git', '-C', str(WORK), *args], capture_output=True, env=env, timeout=300)
    if out.returncode != 0:
        raise RuntimeError(out.stderr.decode('utf-8', 'replace')[:300])
    return out.stdout.decode('utf-8', 'replace')


def main():
    commit = git('rev-parse', 'HEAD').strip()
    print('esp-idf', commit[:12], flush=True)

    targets = []
    for topic, path in EXAMPLES:
        listing = git('ls-tree', '-r', 'HEAD', '--name-only', '--', path)
        files = [l for l in listing.splitlines() if l.strip()]
        if not files:
            print('  [跳过]', topic, path)
            continue
        picked = [f for f in files if f.endswith(KEEP) and '/managed_components/' not in f]
        picked.sort(key=lambda p: (0 if '/main/' in p else 1, len(p)))
        picked = picked[:6]

        out_files = []
        for f in picked:
            rel = f[len(path) + 1:]
            url = f'https://raw.githubusercontent.com/espressif/esp-idf/{commit}/{urllib.parse.quote(f)}'
            blob = None
            for _ in range(3):
                try:
                    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90) as r:
                        blob = r.read()
                    break
                except Exception:
                    time.sleep(2)
            if blob is None:
                print('  [失败]', f)
                continue
            name = f.rsplit('/', 1)[-1]
            if '/' in rel:
                name = rel.replace('/', '__')
            dest = EX / 'esp32' / topic
            dest.mkdir(parents=True, exist_ok=True)
            (dest / name).write_bytes(blob)
            try:
                text = blob.decode('utf-8')
            except UnicodeDecodeError:
                text = blob.decode('latin-1')
            out_files.append({
                'name': name,
                'rel': rel,
                'path': f'examples/esp32/{topic}/{name}',
                'upstream_path': f,
                'url': url,
                'blob_url': f'https://github.com/espressif/esp-idf/blob/{commit}/{f}',
                'bytes': len(blob),
                'sha256': hashlib.sha256(blob).hexdigest(),
                'text': text,
            })
        if not out_files:
            continue
        print('  +', topic, len(out_files), 'files', flush=True)
        targets.append({'topic': topic, 'root': path, 'tree': [f[len(path) + 1:] for f in files][:200],
                        'files': out_files})

    (DATA / 'esp32.json').write_text(json.dumps(
        {'repo': 'espressif/esp-idf', 'commit': commit, 'topics': targets},
        ensure_ascii=False, indent=1), encoding='utf-8')
    print('done', len(targets), 'topics')


if __name__ == '__main__':
    main()
