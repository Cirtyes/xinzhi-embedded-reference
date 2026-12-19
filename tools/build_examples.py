"""从厂商官方仓库抓取离线示例库。

每个文件都按固定提交从上游逐字节下载，并记录上游路径、URL、字节数与 sha256。
本脚本不编写任何固件代码，只产出清单与站点数据。
"""
import hashlib
import json
import pathlib
import subprocess
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
EX = ROOT / 'examples'
DATA = ROOT / 'data'
UA = {'User-Agent': 'EmbeddedRefCatalog/1.0'}

STM_REPO = 'STMicroelectronics/STM32CubeF1'
STMF4_REPO = 'STMicroelectronics/STM32CubeF4'
TI_REPO = 'TexasInstruments/mspm0-sdk'
NXP_REPO = 'nxp-mcuxpresso/mcux-sdk-examples'


def ls_remote(repo, ref):
    """Resolve the branch head commit (API first, then git ls-remote)."""
    url = f'https://api.github.com/repos/{repo}/commits/{ref}'
    try:
        req = urllib.request.Request(url, headers={**UA, 'Accept': 'application/vnd.github+json'})
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.loads(r.read().decode('utf-8'))['sha']
    except Exception as exc:
        print('  api resolve failed, trying git:', repr(exc), flush=True)
    out = subprocess.run(['git', '-c', 'http.sslBackend=openssl', 'ls-remote',
                          f'https://github.com/{repo}', ref],
                         capture_output=True, timeout=180)
    text = out.stdout.decode('utf-8', 'replace')
    lines = [l for l in text.splitlines() if l.strip()]
    if not lines:
        raise RuntimeError(f'cannot resolve {repo} {ref}')
    return lines[0].split()[0]


def raw(repo, commit, path):
    url = f'https://raw.githubusercontent.com/{repo}/{commit}/{path}'
    last = None
    for _ in range(4):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=180) as r:
                return r.read()
        except Exception as e:
            last = e
    raise last


def sha(b):
    return hashlib.sha256(b).hexdigest()


def store(target, topic, upstream_path, data):
    """Write bytes untouched under examples/<target>/<topic>/<basename>."""
    name = upstream_path.rsplit('/', 1)[-1]
    d = EX / target / topic
    d.mkdir(parents=True, exist_ok=True)
    (d / name).write_bytes(data)
    return {
        'name': name,
        'path': f'examples/{target}/{topic}/{name}',
        'upstream_path': upstream_path,
        'bytes': len(data),
        'sha256': sha(data),
    }


MANIFEST = []


def add(target, topic, repo, commit, project_path, files, note=None, optional=()):
    entry = {
        'repo': repo,
        'commit': commit,
        'project_path': project_path,
        'project_url': f'https://github.com/{repo}/tree/{commit}/{project_path}',
        'files': [],
    }
    for p in files:
        try:
            blob = raw(repo, commit, p)
        except Exception:
            if p in optional:
                print('  [可选文件缺失]', p, flush=True)
                continue
            raise
        rec = store(target, topic, p, blob)
        rec['url'] = f'https://raw.githubusercontent.com/{repo}/{commit}/{p}'
        rec['blob_url'] = f'https://github.com/{repo}/blob/{commit}/{p}'
        entry['files'].append(rec)
    if note:
        entry['note'] = note
    MANIFEST.append({'target': target, 'topic': topic, **entry})
    return entry


def main():
    DATA.mkdir(parents=True, exist_ok=True)
    previous = {}
    if (DATA / 'manifest.json').exists():
        try:
            previous = json.loads((DATA / 'manifest.json').read_text(encoding='utf-8'))['generated_from']
        except Exception:
            previous = {}
    commits = {}
    for repo, ref in [(STM_REPO, 'master'), (STMF4_REPO, 'master'),
                      (TI_REPO, 'main'), (NXP_REPO, 'main')]:
        try:
            commits[repo] = ls_remote(repo, f'refs/heads/{ref}')
        except Exception as exc:
            if repo not in previous:
                raise
            commits[repo] = previous[repo]
            print('  复用上次记录的提交:', repo, repr(exc)[:120], flush=True)
        print(repo, commits[repo][:12], flush=True)

    c1s = commits[STM_REPO]
    c4s = commits[STMF4_REPO]
    cti = commits[TI_REPO]
    cnx = commits[NXP_REPO]

    p1 = 'Projects/STM32F103RB-Nucleo/Examples'
    p4 = 'Projects/STM32F429ZI-Nucleo/Examples'
    add('stm32-hal', 'led', STM_REPO, c1s,
        f'{p1}/GPIO/GPIO_IOToggle',
        [f'{p1}/GPIO/GPIO_IOToggle/Src/main.c', f'{p1}/GPIO/GPIO_IOToggle/Inc/main.h'])
    add('stm32-hal', 'timer', STM_REPO, c1s,
        f'{p1}/TIM/TIM_TimeBase',
        [f'{p1}/TIM/TIM_TimeBase/Src/main.c', f'{p1}/TIM/TIM_TimeBase/Inc/main.h'])
    add('stm32-hal', 'uart', STM_REPO, c1s,
        f'{p1}/UART/UART_TwoBoards_ComPolling',
        [f'{p1}/UART/UART_TwoBoards_ComPolling/Src/main.c',
         f'{p1}/UART/UART_TwoBoards_ComPolling/Inc/main.h'])
    add('stm32-hal', 'pwm', STMF4_REPO, c4s,
        f'{p4}/TIM/TIM_PWMOutput',
        [f'{p4}/TIM/TIM_PWMOutput/Src/main.c', f'{p4}/TIM/TIM_PWMOutput/Inc/main.h'],
        note='该例程来自 STM32CubeF4（STM32F429ZI-Nucleo 板），STM32CubeF1 中 F103RB-Nucleo 没有 PWM 示例。')

    # STM32F1 其它可直接摘用的官方设计
    extras = [
        ('i2c', f'{p1}/I2C/I2C_TwoBoards_ComPolling', '两块板通过 I2C 轮询互发数据。'),
        ('spi', f'{p1}/SPI/SPI_FullDuplex_ComPolling', '两块板 SPI 全双工轮询通信。'),
        ('rtc', f'{p1}/RTC/RTC_Alarm', 'RTC 闹钟：设定时间到点触发中断。'),
        ('flash', f'{p1}/FLASH/FLASH_EraseProgram', '片内 Flash 擦除与写入示例。'),
        ('wwdg', f'{p1}/WWDG/WWDG_Example', '窗口看门狗：喂狗太早或太晚都会复位。'),
        ('freertos', 'Projects/STM32F103RB-Nucleo/Applications/FreeRTOS/FreeRTOS_ThreadCreation',
         'FreeRTOS 创建两个任务并交替运行，最经典的入门工程。'),
        ('eeprom-emul', 'Projects/STM32F103RB-Nucleo/Applications/EEPROM/EEPROM_Emulation',
         '官方 EEPROM 模拟：用 Flash 页模拟 EEPROM，掉电后参数可恢复；带磨损均衡与掉电保护思路。'),
    ]
    for topic, path, note in extras:
        if topic == 'eeprom-emul':
            files = [f'{path}/Src/main.c', f'{path}/Src/eeprom.c', f'{path}/Inc/eeprom.h']
            optional = tuple(files[1:])
        else:
            files = [f'{path}/Src/main.c', f'{path}/Inc/main.h', f'{path}/Inc/FreeRTOSConfig.h']
            optional = (f'{path}/Inc/FreeRTOSConfig.h',)
        add('stm32-hal', topic, STM_REPO, c1s, path, files, note=note, optional=optional)

    tib = 'examples/nortos/LP_MSPM0G3507/driverlib'
    for topic, name in [('led', 'gpio_toggle_output'),
                        ('timer', 'timx_timer_mode_periodic_sleep'),
                        ('pwm', 'timx_timer_mode_pwm_edge_sleep'),
                        ('uart', 'uart_rw_multibyte_fifo_poll'),
                        ('adc', 'adc12_single_conversion'),
                        ('spi', 'spi_controller_echo_interrupts'),
                        ('flash', 'flashctl_multiple_size_write')]:
        add('ti-mspm0', topic, TI_REPO, cti, f'{tib}/{name}',
            [f'{tib}/{name}/{name}.c', f'{tib}/{name}/{name}.syscfg'],
            note='MSPM0 例程的 ti_msp_dl_config.c/.h 由 SysConfig 依据 .syscfg 生成，仓库中不存放生成文件。')

    nxb = 'evkmimxrt1180'
    for topic, path in [('led', f'{nxb}/demo_apps/led_blinky/cm33'),
                        ('timer', f'{nxb}/driver_examples/gpt/timer/cm33'),
                        ('pwm', f'{nxb}/driver_examples/pwm/cm33'),
                        ('uart', f'{nxb}/driver_examples/lpuart/polling/cm33'),
                        ('i2c', f'{nxb}/driver_examples/lpi2c/interrupt/cm33')]:
        main_c = {'led': 'led_blinky.c', 'timer': 'gpt_timer.c', 'pwm': 'pwm.c',
                  'uart': 'lpuart_polling.c', 'i2c': 'lpi2c_interrupt.c'}[topic]
        add('nxp-rt1180', topic, NXP_REPO, cnx, path,
            [f'{path}/{main_c}', f'{path}/pin_mux.c', f'{path}/pin_mux.h'])

    NXB = 'evkmimxrt1064'
    for topic, path in [('led', f'{NXB}/demo_apps/led_blinky'),
                        ('timer', f'{NXB}/driver_examples/gpt/timer'),
                        ('pwm', f'{NXB}/driver_examples/pwm'),
                        ('uart', f'{NXB}/driver_examples/lpuart/polling'),
                        ('exti', f'{NXB}/driver_examples/gpio/input_interrupt')]:
        main_c = {'led': 'led_blinky.c', 'timer': 'gpt_timer.c', 'pwm': 'pwm.c',
                  'uart': 'lpuart_polling.c', 'exti': 'gpio_input_interrupt.c'}[topic]
        add('nxp-rt1064', topic, NXP_REPO, cnx, path,
            [f'{path}/{main_c}', f'{path}/pin_mux.c', f'{path}/pin_mux.h'])

    nxp_flash = [
        ('nxp-rt1064', 'evkmimxrt1064/component_examples/flash_component/flexspi_nor', ''),
        ('nxp-rt1180', 'evkmimxrt1180/component_examples/flash_component/flexspi_nor/cm33', 'cm33'),
    ]
    for target, path, board in nxp_flash:
        add(target, 'flash', NXP_REPO, cnx, path,
            [f'{path}/nor_flash.c', f'{path}/nor_flash_ops.c',
             f'{path}/pin_mux.c', f'{path}/pin_mux.h', f'{path}/app.h'],
            note='NXP 官方 FlexSPI NOR Flash 组件示例：初始化 NOR、擦除与按页编程，可用于掉电保存参数。',
            optional=(f'{path}/app.h',))

    EX_LIC = ['Projects/STM32F103RB-Nucleo/Examples/LICENSE.md']
    lic_dir = ROOT / 'sources' / 'licenses'
    lic_dir.mkdir(parents=True, exist_ok=True)
    lic_out = []
    lic_jobs = [
        (STM_REPO, c1s, EX_LIC[0], 'STM32CubeF1-Examples-LICENSE.md'),
        (STMF4_REPO, c4s, 'Projects/STM32F429ZI-Nucleo/Examples/LICENSE.md',
         'STM32CubeF4-Examples-LICENSE.md'),
        (TI_REPO, cti, 'LICENSE.md', 'mspm0-sdk-LICENSE.md'),
        (NXPR_LIC := NXP_REPO, cnx, 'COPYING-BSD-3', 'mcux-sdk-examples-COPYING-BSD-3.txt'),
    ]
    for repo, commit, path, label in lic_jobs:
        blob = None
        for p in [path] + [x for x in ('LICENSE.md', 'LICENSE', 'license.txt', 'COPYING-BSD-3') if x != path]:
            try:
                blob = raw(repo, commit, p)
                path_used = p
                break
            except Exception:
                continue
        if blob is None:
            print('license miss', repo, path, flush=True)
            continue
        (lic_dir / label).write_bytes(blob)
        lic_out.append({'repo': repo, 'commit': commit, 'path': path_used,
                        'file': f'sources/licenses/{label}',
                        'bytes': len(blob), 'sha256': sha(blob)})

    (DATA / 'manifest.json').write_text(
        json.dumps({'generated_from': commits, 'examples': MANIFEST, 'licenses': lic_out},
                   ensure_ascii=False, indent=1), encoding='utf-8')
    print('examples stored', len(MANIFEST), flush=True)


if __name__ == '__main__':
    main()
