import json
import pathlib
import os
import subprocess

WORK = pathlib.Path('_work')
ENV = dict(os.environ, GIT_CONFIG_GLOBAL='NUL')


def git(*a):
    return subprocess.run(['git', '-C', str(WORK / 'mcux-sdk-examples'), *a],
                          capture_output=True, env=ENV, timeout=300).stdout.decode('utf-8', 'replace')


print('--- evkmimxrt1064 driver_examples')
out = git('ls-tree', '-d', 'HEAD', '--name-only', '--', 'evkmimxrt1064/driver_examples')
print(out[:1500])
print('--- demo_apps')
print(git('ls-tree', '-d', 'HEAD', '--name-only', '--', 'evkmimxrt1064/demo_apps')[:800])

print('--- seekfree dirs')
t = json.loads((WORK / 'gitee_RT1064_Library.json').read_text(encoding='utf-8'))['tree']
dirs = [x['path'] for x in t if x['type'] == 'tree']
for base in ['Example/Motherboard_Demo/E3_motor', 'Example/Motherboard_Demo/E4_imu',
             'Example/Motherboard_Demo/E5_display', 'Example/Motherboard_Demo/E8_camera',
             'Example/Coreboard_Demo/E01_gpio_demo']:
    print('==', base)
    for p in sorted(d for d in dirs if d.startswith(base + '/') and d.count('/') <= base.count('/') + 2)[:8]:
        print('   ', p)
blobs = [x['path'] for x in t if x['type'] == 'blob']
for base in ['Example/Coreboard_Demo/E01_gpio_demo', 'Example/Motherboard_Demo/E4_imu']:
    print('== files', base)
    for b in sorted(p for p in blobs if p.startswith(base + '/'))[:10]:
        print('   ', b)
