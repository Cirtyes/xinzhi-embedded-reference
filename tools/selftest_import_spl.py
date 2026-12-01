"""临时自检：用一个结构相同的假压缩包验证 import_spl.py 的路径匹配逻辑。
仅生成在 _tmp/ 下，测试后删除，不会进入 examples 正式目录。"""
import os
import pathlib
import shutil
import subprocess
import sys
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
TMP = ROOT / '_tmp'
SAMPLE = b'/* sample */\nint main(void){return 0;}\n'

BASE = 'STM32F10x_StdPeriph_Lib_V3.5.0/Project/STM32F10x_StdPeriph_Examples/'
LAYOUT = [
    BASE + 'GPIO/GPIO_Toggle/main.c',
    BASE + 'GPIO/GPIO_Toggle/stm32f10x_conf.h',
    BASE + 'TIM/TIM_TimeBase/main.c',
    BASE + 'TIM/PWM_Output/main.c',
    BASE + 'USART/USART_HyperTerminal/main.c',
    BASE + 'USART/USART_HyperTerminal/stm32f10x_it.c',
]

TMP.mkdir(exist_ok=True)
zpath = TMP / 'fake-stsw-stm32054.zip'
with zipfile.ZipFile(zpath, 'w') as z:
    for name in LAYOUT:
        z.writestr(name, SAMPLE)

r = subprocess.run([sys.executable, str(ROOT / 'tools' / 'import_spl.py'), str(zpath)],
                   capture_output=True, cwd=ROOT)
print(r.stdout.decode('utf-8', 'replace'))
print(r.stderr.decode('utf-8', 'replace')[:2000])
print('exit', r.returncode)

spl = ROOT / 'data' / 'spl.json'
print('spl.json exists:', spl.exists())
if spl.exists():
    import json
    d = json.loads(spl.read_text(encoding='utf-8'))
    print('topics:', [(t['topic'], t['inner'], len(t['files'])) for t in d['topics']])

# 清理：删除测试产物，恢复为「未导入」状态
shutil.rmtree(ROOT / 'examples' / 'stm32-spl', ignore_errors=True)
if spl.exists():
    spl.unlink()
shutil.rmtree(TMP, ignore_errors=True)
print('cleaned, spl.json exists:', spl.exists(),
      '| stm32-spl dir exists:', (ROOT / 'examples' / 'stm32-spl').exists())
