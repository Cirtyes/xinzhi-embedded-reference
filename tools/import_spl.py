"""导入 ST 官方 STM32F10x 标准外设库压缩包。

ST 的 SPL（STSW-STM32054）只提供登录后下载，无法自动镜像。
把官方压缩包放进 _vendor/，执行一次本脚本，站点就会在 HAL 之外显示 SPL 示例。

    python tools/import_spl.py                 # 自动在 _vendor/ 里找
    python tools/import_spl.py path/to/lib.zip

不做任何改写：文件逐字节复制，并记录 sha256。
"""
import hashlib
import json
import pathlib
import sys
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / 'data'
EX = ROOT / 'examples' / 'stm32-spl'

TOPICS = [
    ('led', ['gpio/gpio_toggle', 'gpio/gpio_iotoggle']),
    ('timer', ['tim/tim_timebase', 'tim/tim_timebase_it']),
    ('pwm', ['tim/pwm_output', 'tim/tim_pwmoutput']),
    ('uart', ['usart/usart_hyperterminal', 'usart/usart_polling',
              'usart/usart_printf', 'usart/usart_hyperterminal_polling']),
]


def candidates():
    found = []
    for pat in ('stsw-stm32054*.zip', '*stdperiph*.zip', '*standard*peripheral*.zip'):
        found.extend(sorted((ROOT / '_vendor').glob(pat)))
    return found


def text_of(blob):
    for enc in ('utf-8', 'gb18030'):
        try:
            return blob.decode(enc), enc
        except UnicodeDecodeError:
            continue
    return blob.decode('latin-1'), 'latin-1'


def main():
    if len(sys.argv) > 1:
        zips = [pathlib.Path(sys.argv[1])]
    else:
        zips = candidates()
    if not zips:
        print('未找到官方压缩包。请把 STSW-STM32054 的 zip 放到 _vendor/ 后重试。')
        return 1

    src = zips[0]
    print('使用压缩包：', src)
    z = zipfile.ZipFile(src)

    members = {}
    for info in z.infolist():
        if info.is_dir():
            continue
        name = info.filename.replace('\\', '/')
        low = name.lower()
        if '/stm32f10x_stdperiph_examples/' in low or low.startswith('stm32f10x_stdperiph_examples/'):
            members[name] = info
    if not members:
        print('这个压缩包里没有 STM32F10x_StdPeriph_Examples 目录，确认下载的是标准外设库完整包。')
        return 2

    base = min(members, key=lambda p: p.lower().index('stm32f10x_stdperiph_examples/'))
    base = base[:base.lower().index('stm32f10x_stdperiph_examples/') + len('STM32F10x_StdPeriph_Examples/')]

    topics = []
    for topic, keys in TOPICS:
        hit = None
        for name in members:
            rel = name[len(base):].lower()
            if rel.rsplit('/', 1)[0] in keys:
                hit = name[:len(base)] + name[len(base):].rsplit('/', 1)[0] + '/'
                break
        if not hit:
            print('  [跳过]', topic, '示例目录未找到')
            continue
        files = []
        for name, info in sorted(members.items()):
            if not name.startswith(hit):
                continue
            file_name = name.rsplit('/', 1)[-1]
            if not file_name.lower().endswith(('.c', '.h')):
                continue
            blob = z.read(info)
            dest = EX / topic
            dest.mkdir(parents=True, exist_ok=True)
            (dest / file_name).write_bytes(blob)
            txt, enc = text_of(blob)
            files.append({
                'name': file_name,
                'path': f'examples/stm32-spl/{topic}/{file_name}',
                'upstream_path': name,
                'bytes': len(blob),
                'sha256': hashlib.sha256(blob).hexdigest(),
                'encoding': enc,
                'text': txt,
            })
        print('  [收录]', topic, len(files), '个文件 <-', hit)
        topics.append({'topic': topic, 'inner': hit[len(base):], 'files': files})

    if not topics:
        print('没有可收录的示例。')
        return 3

    (DATA / 'spl.json').write_text(json.dumps({
        'zip': src.name,
        'zip_sha256': hashlib.sha256(src.read_bytes()).hexdigest(),
        'inner_base': base,
        'topics': topics,
    }, ensure_ascii=False, indent=1), encoding='utf-8')
    print('\n已写入 data/spl.json，接着运行：python tools/build_catalog.py')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
