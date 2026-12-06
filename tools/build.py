"""一键重建站点数据。

按顺序执行：抓取厂商示例 → 解包 STC → 抓取逐飞 → 抓取 ESP32 → 生成 catalog.js。
任何一步失败都会立即停止并打印原因。
"""
import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
STEPS = [
    ('抓取 STM32 / TI / NXP 官方示例', 'build_examples.py'),
    ('解包 STC 官方演示代码', 'build_stc.py'),
    ('抓取逐飞官方开源库', 'build_seekfree.py'),
    ('抓取 ESP-IDF 官方示例', 'build_esp32.py'),
    ('抓取社区 PID 与传感器驱动', 'build_extra.py'),
    ('生成站点数据 catalog.js', 'build_catalog.py'),
]


def main():
    only = sys.argv[1:]
    for title, script in STEPS:
        if only and script not in only:
            continue
        print('==> ' + title, flush=True)
        r = subprocess.run([sys.executable, str(ROOT / 'tools' / script)])
        if r.returncode != 0:
            print('失败：' + script, flush=True)
            return r.returncode
    print('全部完成。启动预览：python -m http.server 8080 --bind 0.0.0.0', flush=True)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
