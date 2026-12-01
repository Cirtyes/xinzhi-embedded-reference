"""把前端源码里的英文注释统一改成中文（仅替换我写的注释行）。"""
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent

CSS_MAP = {
    'sidebar': '侧边栏',
    'workspace / top bar': '工作区与顶栏',
    'hero': '首屏',
    'search': '搜索框',
    'section heading / segmented': '栏目标题与分段控件',
    'knowledge cards': '知识点卡片',
    'code library': '代码库',
    'sources view': '资料与来源页',
    'algorithm panels': '算法面板',
    'directory tree': '目录树',
    'per-chip function TOC': '芯片功能目录',
    'target detail': '芯片详情',
    'knowledge detail': '知识点详情',
    'reader dialog': '阅读弹窗',
    'footer': '页脚',
    'segmented': '分段控件',
}

JS_MAP = {
    'helpers': '工具函数',
    'routing': '路由',
    'render': '渲染入口',
    'knowledge view': '知识速查视图',
    'code view': '代码库视图',
    'sources view': '资料与来源视图',
    'saved view': '收藏视图',
    'wiring': '事件绑定',
}


def fix_css(text):
    def repl(m):
        inner = m.group(1).strip()
        key = inner.strip('-').strip()
        cn = CSS_MAP.get(key.lower())
        return '/* ---------------- ' + (cn or inner) + ' ---------------- */' if cn else m.group(0)
    return re.sub(r'/\*\s*-+\s*(.*?)\s*-+\s*\*/', repl, text)


def fix_js(text):
    def repl(m):
        inner = m.group(1).strip()
        key = inner.strip('-').strip()
        cn = JS_MAP.get(key.lower())
        return '/* ---------------- ' + (cn or inner) + ' ---------------- */' if cn else m.group(0)
    text = re.sub(r'/\*\s*-+\s*(.*?)\s*-+\s*\*/', repl, text)
    text = text.replace('catch (e) { /* ignore */ }', 'catch (e) { /* 忽略存储异常 */ }')
    return text


for rel, fn in [('assets/style.css', fix_css), ('assets/app.js', fix_js)]:
    p = ROOT / rel
    src = p.read_text(encoding='utf-8')
    out = fn(src)
    p.write_text(out, encoding='utf-8')
    print(rel, '已更新' if out != src else '无变化')
