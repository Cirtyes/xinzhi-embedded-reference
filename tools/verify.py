"""校验 examples/ 下的每个文件与其上游 sha256 记录一致。"""
import hashlib
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / 'data'


def sha(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def main():
    bad = 0
    total = 0

    manifest = json.loads((DATA / 'manifest.json').read_text(encoding='utf-8'))
    for item in manifest['examples']:
        for f in item['files']:
            total += 1
            p = ROOT / f['path']
            if not p.exists():
                print('缺少文件', f['path']); bad += 1; continue
            got = sha(p)
            if got != f['sha256']:
                print('校验失败', f['path'], got[:12], f['sha256'][:12]); bad += 1

    stc = json.loads((DATA / 'stc.json').read_text(encoding='utf-8'))
    for g in stc['topics']:
        for f in g['files']:
            total += 1
            p = ROOT / f['path']
            if not p.exists():
                print('缺少文件', f['path']); bad += 1; continue
            if sha(p) != f['sha256']:
                print('校验失败', f['path']); bad += 1

    spl = DATA / 'spl.json'
    if spl.exists():
        for g in json.loads(spl.read_text(encoding='utf-8'))['topics']:
            for f in g['files']:
                total += 1
                p = ROOT / f['path']
                if not p.exists() or sha(p) != f['sha256']:
                    print('校验失败', f['path']); bad += 1

    sf = DATA / 'seekfree.json'
    if sf.exists():
        for t in json.loads(sf.read_text(encoding='utf-8'))['targets']:
            for g in t['examples']:
                for f in g['files']:
                    total += 1
                    p = ROOT / f['path']
                    if not p.exists() or sha(p) != f['sha256']:
                        print('校验失败', f['path']); bad += 1

    esp = DATA / 'esp32.json'
    if esp.exists():
        for g in json.loads(esp.read_text(encoding='utf-8'))['topics']:
            for f in g['files']:
                total += 1
                p = ROOT / f['path']
                if not p.exists() or sha(p) != f['sha256']:
                    print('校验失败', f['path']); bad += 1

    extra = DATA / 'extra.json'
    if extra.exists():
        for t in json.loads(extra.read_text(encoding='utf-8'))['targets']:
            for g in t['examples']:
                for f in g['files']:
                    total += 1
                    p = ROOT / f['path']
                    if not p.exists() or sha(p) != f['sha256']:
                        print('校验失败', f['path']); bad += 1

    vis = DATA / 'vision.json'
    if vis.exists():
        for g in json.loads(vis.read_text(encoding='utf-8'))['target']['examples']:
            for f in g['files']:
                total += 1
                p = ROOT / f['path']
                if not p.exists() or sha(p) != f['sha256']:
                    print('校验失败', f['path']); bad += 1

    save = DATA / 'save.json'
    if save.exists():
        s = json.loads(save.read_text(encoding='utf-8'))
        groups = list(s.get('examples', {}).values())
        for nt in s.get('newTargets', []):
            groups.append(nt['examples'])
        for group in groups:
            for g in group:
                for f in g['files']:
                    total += 1
                    p = ROOT / f['path']
                    if not p.exists() or sha(p) != f['sha256']:
                        print('校验失败', f['path']); bad += 1

    print(f'已校验 {total} 个文件，失败 {bad} 个。')
    return 1 if bad else 0


if __name__ == '__main__':
    raise SystemExit(main())
