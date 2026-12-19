"""增量抓取：各平台掉电保存类官方例程 + 逐飞 TC264 分组。

只抓新增文件，不改动已有数据，网络慢时也能很快完成。
结果写入 data/save.json，由 build_catalog.py 合并进 catalog.js。
"""
import hashlib
import json
import pathlib
import time
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
EX = ROOT / 'examples'
DATA = ROOT / 'data'
UA = {'User-Agent': 'xinzhi-catalog'}

TOPIC_TITLE = {
    'flash': '片内 Flash 读写',
    'eeprom': 'EEPROM 读写',
    'nvs': 'NVS 键值存储',
    'led': 'GPIO 点灯',
    'pwm': 'PWM 输出',
    'encoder': '编码器测速',
    'adc': 'ADC 采样',
    'pit': '周期定时中断',
}

GITHUB = [
    # target, topic, repo, branch, dir, files, title, desc
    ('ti-mspm0', 'flash', 'TexasInstruments/mspm0-sdk', 'main',
     'examples/nortos/LP_MSPM0G3507/driverlib/flashctl_multiple_size_write',
     ['flashctl_multiple_size_write.c', 'flashctl_multiple_size_write.syscfg'],
     '片内 Flash 读写（flashctl）',
     'TI 官方 flashctl 多尺寸读写例程：擦除、按字/页写入并回读校验，可做参数掉电保存。'),
    ('nxp-rt1064', 'flash', 'nxp-mcuxpresso/mcux-sdk-examples', 'main',
     'evkmimxrt1064/component_examples/flash_component/flexspi_nor',
     ['nor_flash.c', 'nor_flash_ops.c', 'pin_mux.c', 'pin_mux.h', 'app.h'],
     'NOR Flash 组件（FlexSPI）',
     'NXP 官方 FlexSPI NOR Flash 组件示例：初始化 NOR、擦除与按页编程，可用于掉电保存参数。'),
    ('nxp-rt1180', 'flash', 'nxp-mcuxpresso/mcux-sdk-examples', 'main',
     'evkmimxrt1180/component_examples/flash_component/flexspi_nor/cm33',
     ['nor_flash.c', 'nor_flash_ops.c', 'pin_mux.c', 'pin_mux.h', 'app.h'],
     'NOR Flash 组件（FlexSPI · CM33）',
     'NXP 官方 FlexSPI NOR Flash 组件示例（CM33 核）：初始化、擦除与按页编程。'),
]

GITEE = [
    ('sf-stc8h', 'eeprom', 'STC8H8K64_Library',
     'Example/11-EEPROM Demo',
     ['USER/src/main.c', 'USER/src/isr.c', 'USER/inc/isr.h'],
     'EEPROM 读写',
     '逐飞 STC8H8K64 官方 EEPROM 例程：片内 EEPROM 读写，掉电不丢数据。'),
    ('sf-stc32g', 'flash', 'STC32G12K128_Library',
     'Example/Coreboard_Demo/E08_flash_demo',
     ['user/main.c', 'user/isr.c', 'user/isr.h'],
     '片内 Flash 读写',
     '逐飞 STC32G 官方 Flash 读写例程：保存参数、上电读回。'),
    ('sf-mspm0', 'flash', 'MSPM0G3507_Library',
     'Example/Coreboard_Demo/E08_flash_demo',
     ['user/src/main.c', 'user/src/isr.c', 'user/inc/isr.h'],
     '片内 Flash 读写',
     '逐飞 MSPM0 官方 Flash 读写例程。'),
]

TC264 = [
    ('led', 'Example/Coreboard_Demo/E01_gpio_demo', 'GPIO 点灯', '逐飞 TC264 官方点灯例程。'),
    ('pwm', 'Example/Coreboard_Demo/E04_pwm_demo', 'PWM 输出', '逐飞 TC264 官方 PWM 例程。'),
    ('encoder', 'Example/Coreboard_Demo/E07_encoder_demo', '编码器测速', '逐飞 TC264 官方编码器例程。'),
    ('adc', 'Example/Coreboard_Demo/E03_adc_demo', 'ADC 采样', '逐飞 TC264 官方 ADC 例程。'),
    ('pit', 'Example/Coreboard_Demo/E05_pit_demo', '周期定时中断', '逐飞 TC264 官方周期中断例程。'),
    ('eeprom', 'Example/Coreboard_Demo/E08_eeprom_demo', 'EEPROM 读写', '逐飞 TC264 官方 EEPROM 例程：掉电保存参数。'),
]
TC264_FILES = ['user/cpu0_main.c', 'user/cpu0_main.h', 'user/cpu1_main.c',
               'user/isr.c', 'user/isr.h', 'user/isr_config.h']


def fetch(url, tries=4):
    last = None
    for _ in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
                return r.read()
        except Exception as e:
            last = e
            time.sleep(2)
    raise last


def text_of(blob):
    for enc in ('utf-8', 'gb18030'):
        try:
            return blob.decode(enc)
        except UnicodeDecodeError:
            continue
    return blob.decode('latin-1')


def get_file(target, topic, repo, ref, dir_path, rel, kind):
    if kind == 'github':
        url = f'https://raw.githubusercontent.com/{repo}/{ref}/{urllib.parse.quote(dir_path + "/" + rel)}'
        blob_url = f'https://github.com/{repo}/blob/{ref}/{dir_path}/{rel}'
    else:
        url = f'https://gitee.com/seekfree/{repo}/raw/{ref}/{urllib.parse.quote(dir_path + "/" + rel)}'
        blob_url = f'https://gitee.com/seekfree/{repo}/blob/{ref}/{dir_path}/{rel}'
    blob = fetch(url)
    name = rel.rsplit('/', 1)[-1]
    if name in ('main.c', 'isr.c', 'isr.h') and rel.count('/'):
        # 同名文件按上层目录区分不会出现在同一 topic 里，保持原名即可
        pass
    dest = EX / target / topic
    dest.mkdir(parents=True, exist_ok=True)
    (dest / name).write_bytes(blob)
    return {
        'name': name, 'rel': rel, 'path': f'examples/{target}/{topic}/{name}',
        'upstream_path': f'{dir_path}/{rel}',
        'url': url, 'blob_url': blob_url,
        'bytes': len(blob), 'sha256': hashlib.sha256(blob).hexdigest(),
        'text': text_of(blob),
    }


def main():
    out = {'examples': {}, 'newTargets': []}
    for target, topic, repo, ref, d, files, title, desc in GITHUB:
        try:
            recs = [get_file(target, topic, repo, ref, d, f, 'github') for f in files]
        except Exception as e:
            print('  跳过', target, topic, repr(e)[:100])
            continue
        print('  +', target, topic, len(recs))
        out['examples'].setdefault(target, []).append({
            'topic': topic, 'title': title, 'desc': desc,
            'repo': repo, 'commit': ref, 'project_path': d,
            'project_url': f'https://github.com/{repo}/tree/{ref}/{urllib.parse.quote(d)}',
            'note': '官方原件，逐字节保存。', 'files': recs,
        })
    for target, topic, repo, d, files, title, desc in GITEE:
        try:
            recs = [get_file(target, topic, repo, 'master', d, f, 'gitee') for f in files]
        except Exception as e:
            print('  跳过', target, topic, repr(e)[:100])
            continue
        print('  +', target, topic, len(recs))
        out['examples'].setdefault(target, []).append({
            'topic': topic, 'title': title, 'desc': desc,
            'repo': 'SeekFree/' + repo, 'commit': 'master', 'project_path': d,
            'project_url': f'https://gitee.com/seekfree/{repo}/tree/master/{urllib.parse.quote(d)}',
            'note': '逐飞科技官方开源库源码。', 'files': recs,
        })

    tc_examples = []
    for topic, d, title, desc in TC264:
        try:
            recs = [get_file('sf-tc264', topic, 'TC264_Library', 'master', d, f, 'gitee')
                    for f in TC264_FILES]
        except Exception as e:
            print('  跳过 sf-tc264', topic, repr(e)[:100])
            continue
        print('  + sf-tc264', topic, len(recs))
        tc_examples.append({
            'topic': topic, 'title': title, 'desc': desc,
            'repo': 'SeekFree/TC264_Library', 'commit': 'master', 'project_path': d,
            'project_url': f'https://gitee.com/seekfree/TC264_Library/tree/master/{urllib.parse.quote(d)}',
            'note': '逐飞科技 TC264 官方开源库源码（AURIX 双核工程）。', 'files': recs,
        })
    if tc_examples:
        out['newTargets'].append({
            'id': 'sf-tc264', 'name': '逐飞 TC264', 'lib': '逐飞开源库',
            'vendor': '逐飞科技 SeekFree', 'chip': 'TC264（逐飞核心板，TriCore 双核）',
            'stack': 'AURIX Development Studio + Seekfree_TC264_Opensource_Library',
            'desc': '逐飞 TC264 官方开源库：点灯、PWM、编码器、ADC、周期中断、EEPROM 例程。',
            'docs': [
                {'label': 'Gitee 官方仓库', 'url': 'https://gitee.com/seekfree/TC264_Library'},
                {'label': 'Infineon AURIX 产品页', 'url': 'https://www.infineon.com/cms/en/product/microcontroller/32-bit-tricore-microcontroller/'},
            ],
            'examples': tc_examples,
        })

    (DATA / 'save.json').write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding='utf-8')
    print('done: targets', len(out['examples']), 'new', len(out['newTargets']),
          'tc examples', sum(len(t['examples']) for t in out['newTargets']))


if __name__ == '__main__':
    main()
