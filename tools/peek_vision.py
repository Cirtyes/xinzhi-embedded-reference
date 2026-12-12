import subprocess
import urllib.request

UA = {'User-Agent': 'xinzhi-catalog'}

TARGETS = [
    ('hao-yue-1/SmartCar', 'main', 'Seekfree_TC264_Opensource_Library/CODE/ImageBasic.c'),
    ('hao-yue-1/SmartCar', 'main', 'Seekfree_TC264_Opensource_Library/CODE/Binarization.c'),
    ('dxbsw/Balanced_Beacon_Smart_Car', 'main', 'APP/LQ_ImageProcess.c'),
    ('dxbsw/Balanced_Beacon_Smart_Car', 'main', 'APP/LQ_CAMERA.c'),
    ('wwumingxu/PVC-Simulator', 'main', 'gatecar-simulator/controllers/ustb/scan_lane.h'),
]

for repo, branch, path in TARGETS:
    url = f'https://raw.githubusercontent.com/{repo}/{branch}/{path}'
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
            txt = r.read().decode('utf-8', 'replace')
    except Exception as e:
        print('ERR', path, repr(e)[:80])
        continue
    print('=====', path, len(txt), 'chars')
    lines = [l for l in txt.splitlines() if l.strip()]
    for l in lines[:16]:
        print('   ', l[:100])
