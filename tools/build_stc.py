"""从 STC 官方 ZIP 中解出示例代码，并生成对应的数据文件。

STC（宏晶科技）在 stcmicro.com 发布官方演示代码压缩包。压缩包保持字节不变，
脚本只解压其中的成员，不改写任何源码。
"""
import hashlib
import json
import pathlib
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
EX = ROOT / 'examples'
DATA = ROOT / 'data'
ZIP = ROOT / '_vendor' / 'stc8g-8h-lib-demo-code-20220509.zip'
ZIP_URL = 'http://www.stcmicro.com/rar/demo/stc8g-8h-lib-demo-code-20220509.zip'

STC_PICKS = [
    ('led', '独立例程/01-IO-跑马灯', '跑马灯（GPIO 输出）'),
    ('marquee', '独立例程/01-IO-跑马灯', '跑马灯流水灯'),
    ('timer', '独立例程/02-Timer0-Timer1-Timer2-Timer3-Timer4测试程序', '5 个定时器测试'),
    ('uart', '独立例程/06-串口1中断模式与电脑收发测试', '串口 1 中断收发'),
    ('pwm', '独立例程/11-高级PWM1-PWM2-PWM3-PWM4驱动P6口呼吸灯实验程序-STC8H', '高级 PWM 呼吸灯'),
    ('breath', '独立例程/11-高级PWM1-PWM2-PWM3-PWM4驱动P6口呼吸灯实验程序-STC8H', '呼吸灯'),
    ('adc', '独立例程/03-多路ADC转换-串口2发送', '多路 ADC 采样'),
    ('exti', '独立例程/13-外中断INT0-INT1-INT2-INT3- INT4测试', '外部中断 INT0~INT4'),
    ('dual-uart', '独立例程/05-串口1串口2中断模式与电脑收发测试', '双串口中转'),
    ('eeprom', '独立例程/10-通过串口1发送命令读写EEPROM测试程序', 'EEPROM 读写'),
    ('pwm8', '独立例程/12-高级PWM5-PWM6-PWM7-PWM8输出测试程序-STC8H', 'PWM5~PWM8 输出'),
]


def real(name):
    try:
        return name.encode('cp437').decode('gb18030')
    except Exception:
        try:
            return name.encode('cp437').decode('utf-8')
        except Exception:
            return name


def text_of(blob):
    for enc in ('utf-8', 'gb18030'):
        try:
            return blob.decode(enc), enc
        except UnicodeDecodeError:
            continue
    return blob.decode('latin-1'), 'latin-1'


def main():
    zip_sha = hashlib.sha256(ZIP.read_bytes()).hexdigest()
    z = zipfile.ZipFile(ZIP)
    index = {}
    for info in z.infolist():
        index[real(info.filename)] = info

    groups = []
    for topic, folder, label in STC_PICKS:
        files = []
        tree = []
        for name, info in sorted(index.items()):
            if not name.startswith(folder + '/') or info.is_dir():
                continue
            tree.append(name[len(folder) + 1:])
            base = name.rsplit('/', 1)[-1]
            if not base.lower().endswith(('.c', '.h')):
                continue
            blob = z.read(info)
            dest = EX / 'stc8h' / topic
            dest.mkdir(parents=True, exist_ok=True)
            (dest / base).write_bytes(blob)
            txt, enc = text_of(blob)
            files.append({
                'name': base,
                'path': f'examples/stc8h/{topic}/{base}',
                'upstream_path': name,
                'bytes': len(blob),
                'sha256': hashlib.sha256(blob).hexdigest(),
                'encoding': enc,
                'text': txt,
            })
        groups.append({'topic': topic, 'label': label, 'inner': folder,
                       'tree': tree, 'files': files})

    (DATA / 'stc.json').write_text(
        json.dumps({'zip_url': ZIP_URL, 'zip_sha256': zip_sha,
                    'zip_bytes': ZIP.stat().st_size, 'topics': groups},
                   ensure_ascii=False, indent=1), encoding='utf-8')
    print('STC topics', len(groups), 'files',
          sum(len(g['files']) for g in groups), flush=True)


if __name__ == '__main__':
    main()
