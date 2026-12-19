"""汇总官方例程、完整目录树、无注释版本，生成 data/catalog.js。"""
import json
import pathlib
import re
import subprocess

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / 'data'
WORK = ROOT / '_work'

TOPICS = {
    'led': 'GPIO 点灯',
    'marquee': '跑马灯',
    'breath': '呼吸灯',
    'timer': '定时器',
    'pwm': 'PWM 输出',
    'uart': '串口通信',
    'adc': 'ADC 采样',
    'spi': 'SPI 通信',
    'i2c': 'I2C 通信',
    'exti': '外部中断',
    'motor': '电机控制',
    'oled': 'OLED 显示',
    'imu': '陀螺仪 / IMU',
    'encoder': '编码器测速',
    'camera': '摄像头采集',
    'eeprom-emul': 'EEPROM 模拟',
    'nvs': 'NVS 键值存储',
    'key': '按键输入',
    'pit': '周期定时中断',
    'dual-uart': '双串口中转',
    'eeprom': 'EEPROM 读写',
    'pwm8': 'PWM 多通道',
    'rtc': 'RTC 实时时钟',
    'flash': '片内 Flash 读写',
    'wwdg': '窗口看门狗',
    'freertos': 'FreeRTOS 多任务',
}

DESC = {
    ('stm32-hal', 'led'): 'IOToggle 例程：把 LED 配置为推挽输出，在主循环里循环翻转，是最小的 HAL GPIO 例程。',
    ('stm32-hal', 'timer'): 'TIM_TimeBase 例程：TIM3 计数时钟 10 kHz、周期 10000，产生 1 s 更新中断并在中断里翻转 LED。',
    ('stm32-hal', 'uart'): 'UART_TwoBoards_ComPolling：两块板以 9600 8N1 轮询互发，按下用户按键后发送缓冲区并比对收到的数据。',
    ('stm32-hal', 'pwm'): 'TIM_PWMOutput 例程：TIM3 四通道输出约 22.5 kHz PWM，四路占空比分别为 50% / 37.5% / 25% / 12.5%。',
    ('stm32-spl', 'led'): '官方 GPIO_Toggle 示例：标准外设库 API 配置 GPIO 并翻转 LED。',
    ('stm32-spl', 'timer'): 'TIM_TimeBase 示例：标准外设库配置定时器时基与更新中断。',
    ('stm32-spl', 'pwm'): 'PWM_Output 示例：标准外设库配置 TIM 输出 PWM 波形。',
    ('stm32-spl', 'uart'): 'USART 示例：标准外设库配置串口收发。',
    ('ti-mspm0', 'led'): 'GPIO 翻转例程：由 SysConfig 配置 LED 引脚，主循环里 DL_GPIO_togglePins 翻转后延时。',
    ('ti-mspm0', 'timer'): '定时器周期中断例程（periodic sleep 变体）：中断回调里翻转 LED，可配合低功耗模式运行。',
    ('ti-mspm0', 'pwm'): '边沿对齐 PWM 例程：频率与占空比由 SysConfig 设定，主程序只启动计数器并进入 WFI。',
    ('ti-mspm0', 'uart'): 'UART 多字节 FIFO 轮询例程：收到数据后回显，展示 DL_UART 的发送与接收循环。',
    ('ti-mspm0', 'adc'): 'ADC12 单次转换例程：由 SysConfig 配置通道与参考源，读取转换结果。',
    ('ti-mspm0', 'spi'): 'SPI 主机中断方式收发例程，可配合从机或内部回环验证时序。',
    ('stc8h', 'led'): '跑马灯例程：GPIO 输出配合软件延时，在主循环里轮流点亮 P 口 LED。',
    ('stc8h', 'timer'): 'Timer0~Timer4 五路定时器中断测试，演示各定时器的初始化与中断服务函数写法。',
    ('stc8h', 'uart'): '串口 1 中断方式与电脑收发测试，含发送缓冲与接收中断处理。',
    ('stc8h', 'pwm'): 'STC8H 高级 PWM（PWMA）驱动 P6 口呼吸灯，演示 PWM 初始化与占空比递增。',
    ('stc8h', 'adc'): '多路 ADC 转换，并把结果通过串口 2 发出，适合配合串口助手观察。',
    ('stc8h', 'exti'): 'INT0~INT4 五路外部中断测试，演示中断初始化与中断服务函数。',
    ('nxp-rt1180', 'led'): 'led_blinky 演示：完成引脚复用初始化后周期性翻转板载 LED。',
    ('nxp-rt1180', 'timer'): 'GPT 定时器中断例程：按固定周期进入中断并翻转 LED。',
    ('nxp-rt1180', 'pwm'): 'eFlexPWM 例程：配置 PWM 周期与占空比并输出到引脚。',
    ('nxp-rt1180', 'uart'): 'LPUART 轮询收发例程：回显收到的字符。',
    ('nxp-rt1180', 'i2c'): 'LPI2C 中断方式例程：主机发起传输并在中断回调中处理事件。',
    ('nxp-rt1064', 'led'): 'NXP 官方 led_blinky：初始化引脚后周期性翻转板载 LED。',
    ('nxp-rt1064', 'timer'): 'GPT 定时器中断例程：按固定周期进入中断。',
    ('nxp-rt1064', 'pwm'): 'eFlexPWM 例程：配置周期与占空比并输出。',
    ('nxp-rt1064', 'uart'): 'LPUART 轮询收发：回显收到的字符。',
    ('nxp-rt1064', 'exti'): 'GPIO 输入中断例程：按键触发中断服务。',
    ('sf-rt1064', 'led'): '逐飞 RT1064 官方例程：GPIO 点灯。',
    ('sf-rt1064', 'pwm'): '逐飞 RT1064 PWM 例程：定时器输出 PWM。',
    ('sf-rt1064', 'encoder'): '逐飞 RT1064 编码器例程：正交解码测速。',
    ('sf-rt1064', 'imu'): '逐飞 RT1064 IMU660RA 例程：读取六轴数据。',
    ('sf-rt1064', 'oled'): '逐飞 RT1064 OLED 显示例程。',
    ('sf-rt1064', 'motor'): '逐飞 RT1064 单电机驱动例程（HIP4082）。',
    ('sf-rt1064', 'camera'): '逐飞 RT1064 OV7725 采集例程：配合逐飞助手看图。',
    ('sf-rt1064', 'flash'): '逐飞 RT1064 片内 Flash 读写例程：掉电前保存参数、上电读回。',
    ('stm32-hal', 'eeprom-emul'): 'ST 官方 EEPROM 模拟：用 Flash 页模拟 EEPROM，掉电后参数可恢复，带磨损均衡。',
    ('esp32', 'nvs'): 'ESP-IDF 官方 NVS 读写示例：按键写值、重启后读回，掉电不丢数据。',
    ('ti-mspm0', 'flash'): 'TI 官方 flashctl 多尺寸读写例程：擦除、按字/页写入并回读校验，可做参数掉电保存。',
    ('nxp-rt1064', 'flash'): 'NXP 官方 FlexSPI NOR Flash 组件：初始化 NOR、擦除与编程，掉电保存参数。',
    ('nxp-rt1180', 'flash'): 'NXP 官方 FlexSPI NOR Flash 组件（CM33）：初始化、擦除与编程。',
    ('sf-stc8h', 'eeprom'): '逐飞 STC8H8K64 官方 EEPROM 例程：片内 EEPROM 读写，掉电不丢。',
    ('sf-stc32g', 'flash'): '逐飞 STC32G 官方 Flash 读写例程：保存参数、上电读回。',
    ('sf-mspm0', 'flash'): '逐飞 MSPM0 官方 Flash 读写例程。',
    ('sf-tc264', 'led'): '逐飞 TC264 官方点灯例程。',
    ('sf-tc264', 'pwm'): '逐飞 TC264 官方 PWM 例程。',
    ('sf-tc264', 'encoder'): '逐飞 TC264 官方编码器例程。',
    ('sf-tc264', 'adc'): '逐飞 TC264 官方 ADC 例程。',
    ('sf-tc264', 'pit'): '逐飞 TC264 官方周期中断例程。',
    ('sf-tc264', 'eeprom'): '逐飞 TC264 官方 EEPROM 例程：掉电保存参数。',
    ('sf-stc8h', 'led'): '逐飞 STC8H 官方例程：GPIO 翻转点亮核心板 LED，含 isr.c 中断框架。',
    ('sf-stc8h', 'motor'): '逐飞 STC8H PWM 例程：定时器 PWM 输出，可直接作电机调速的底层驱动。',
    ('sf-stc8h', 'oled'): '逐飞官方 OLED 驱动：0.96 寸 SPI OLED，含字库、画点、字符、图形接口。',
    ('sf-stc8h', 'imu'): '逐飞官方 IMU963RA 驱动：九轴姿态传感器（加速度 + 陀螺仪 + 磁力计）。',
    ('sf-stc32g', 'led'): '逐飞 STC32G 官方例程：GPIO 点灯，演示库函数初始化流程。',
    ('sf-stc32g', 'motor'): '逐飞 STC32G 双电机驱动例程（HIP4082），含方向与 PWM 占空比控制。',
    ('sf-stc32g', 'encoder'): '逐飞 STC32G 编码器例程：正交解码读取方向与计数，是测速环的输入。',
    ('sf-stc32g', 'imu'): '逐飞 STC32G IMU963RA 例程：读取九轴原始数据并换算物理量。',
    ('sf-mspm0', 'led'): '逐飞 MSPM0 官方例程：GPIO 点灯。',
    ('sf-mspm0', 'pwm'): '逐飞 MSPM0 PWM 例程：定时器 PWM 输出。',
    ('sf-mspm0', 'motor'): '逐飞 MSPM0 单电机驱动例程（HIP4082），含方向控制与 PWM 调速。',
    ('sf-mspm0', 'oled'): '逐飞官方 OLED 驱动：SPI OLED 显存操作与字符/图形显示接口。',
    ('sf-mspm0', 'imu'): '逐飞官方 IMU963RA 驱动：九轴数据读取与单位换算。',
    ('esp32', 'led'): 'blink 示例：按 CONFIG_BLINK_GPIO 翻转 LED，演示 GPIO 输出与 FreeRTOS 延时。',
    ('esp32', 'breath'): 'LEDC 渐变示例：用硬件 fade 让占空比平滑升降，就是标准的呼吸灯写法。',
    ('stc8h', 'marquee'): '官方跑马灯例程：按顺序点亮多个 LED，形成流水效果。',
    ('stc8h', 'breath'): '官方呼吸灯例程：高级 PWM 逐级改变占空比，亮度由暗到亮再回落。',
    ('stm32-hal', 'i2c'): '官方 I2C 双板轮询通信：START → 地址 → 数据 → STOP 的完整时序。',
    ('stm32-hal', 'spi'): '官方 SPI 全双工轮询通信：主机发一字节同时收一字节。',
    ('stm32-hal', 'rtc'): 'RTC 闹钟示例：配置日历与闹钟，到点触发中断。',
    ('stm32-hal', 'flash'): '片内 Flash 擦除/写入：注意先解锁、按页擦除、写完上锁。',
    ('stm32-hal', 'wwdg'): '窗口看门狗：喂狗时间必须在窗口内，太早太晚都会复位。',
    ('stm32-hal', 'freertos'): 'FreeRTOS 双任务示例：任务创建、优先级与延时，多任务入门首选。',
    ('stc8h', 'dual-uart'): '串口 1 与串口 2 同时中断收发，可做串口透传/中转。',
    ('stc8h', 'eeprom'): '通过串口命令读写片内 EEPROM，掉电保存参数的常用做法。',
    ('stc8h', 'pwm8'): '高级 PWM 的 5~8 通道输出测试，适合多路调光/多电机。',
    ('sf-stc8h', 'key'): '逐飞官方按键例程：GPIO 输入 + 消抖。',
    ('sf-stc8h', 'exti'): '逐飞官方外部中断例程：按键触发中断。',
    ('sf-stc8h', 'pit'): '逐飞官方周期定时中断例程，可做系统时基。',
    ('sf-stc8h', 'adc'): '逐飞官方 ADC 采样例程。',
    ('esp32', 'pwm'): 'LEDC 基础示例：配置定时器与通道输出 PWM，并渐变占空比。',
    ('esp32', 'timer'): 'GPTimer 示例：通用定时器周期报警回调，可做高精度时基。',
    ('esp32', 'uart'): 'UART echo 示例：回显串口收到的数据。',
    ('esp32', 'exti'): 'GPIO 示例：按键中断与轮询两种读取方式。',
    ('esp32', 'adc'): 'ADC oneshot 示例：单次采样并用校准换算电压。',
    ('esp32', 'i2c'): 'I2C 基础示例：主机读写 I2C 从机。',
    ('esp32', 'oled'): 'I2C OLED 示例：用 u8g2 驱动 SSD1306 显示屏。',
}

SETUP = {
    'stm32-hal': [
        '用 STM32CubeIDE / Keil 打开官方工程目录，或把 Src/main.c 与 Inc/main.h 加入你的工程。',
        '例程依赖 CubeMX 生成的 SystemClock_Config 与 MSP 初始化，单独拷贝 main.c 需自行保留这些函数。',
        '板级 LED 引脚以官方工程所在开发板为准，换板请先改引脚宏。'
    ],
    'ti-mspm0': [
        '用 CCS 导入 mspm0-sdk 中同名示例，或新建工程后替换 .c 内容。',
        'ti_msp_dl_config.c/.h 由 SysConfig 依据本页 .syscfg 自动生成，不要手改。',
        '引脚与外设实例以 .syscfg 为准，换板需在 SysConfig 中重配。'
    ],
    'stc8h': [
        '用 STC-ISP 下载官方演示包，Keil C51 打开对应工程。',
        'STC8xxxx.H 为寄存器定义头文件，必须与 .c 一起编译。',
        '示例面向 STC8H 系列，其它型号寄存器可能存在差异。'
    ],
    'nxp-rt1180': [
        '在 MCUXpresso IDE 或 ARMGCC 中导入 mcux-sdk-examples 对应工程。',
        'pin_mux.c/.h 由 MCUXpresso Config Tools 生成，负责引脚与时钟复用。',
        'RT1180 为双核（CM33 + CM7），示例位于 cm33 目录。'
    ],
    'nxp-rt1064': [
        '用 MCUXpresso IDE / Keil / ARMGCC 打开 mcux-sdk-examples 的 evkmimxrt1064 工程。',
        'pin_mux.c/.h 由配置工具生成，换板需重配引脚与 SDRAM/FlexSPI。',
        'RT1064 是 Cortex-M7，注意 Cache 与内存布局。'
    ],
    'sf-rt1064': [
        '用 Keil MDK 或 IAR 打开 Example 下对应工程（.uvprojx / .ewp），整目录使用。',
        '依赖 libraries/zf_device、zf_driver、zf_common 三层库与 NXP SDK。',
        '例程面向逐飞 RT1064 核心板 + 母板，换板需改引脚。'
    ],
    'sf-tc264': [
        '用 AURIX Development Studio（ADS）导入 Example 下对应工程，整目录使用。',
        '依赖逐飞库与英飞凌 iLLD；双核工程（cpu0_main.c / cpu1_main.c）注意核间分工。',
        '例程面向逐飞 TC264 核心板，引脚按逐飞定义。'
    ],
    'stm32-spl': [
        '把官方包 Project/STM32F10x_StdPeriph_Examples 下的工程目录用 Keil 打开。',
        '工程依赖 Libraries/STM32F10x_StdPeriph_Driver 与 CMSIS，不要只拷 main.c。',
        '引脚与晶振按自己板子修改，示例默认板是 STM3210E-EVAL。'
    ],
    'sf-stc8h': [
        '用 Keil C51 打开 gitee 仓库里 Example 下对应工程（.uvproj），整目录使用。',
        '工程依赖 Seekfree_STC8H8K64x_Opensource_Library 下的库文件与 headfile.h。',
        '逐飞库按核心板引脚写死，换板请先核对 pin 定义。'
    ],
    'sf-stc32g': [
        '用 Keil C251 打开 Example 下对应工程，整目录使用。',
        '依赖 Libraries 下的 zf_device / zf_driver / zf_common 三层库。',
        '例程面向逐飞 STC32G 核心板 + 母板组合。'
    ],
    'sf-mspm0': [
        '用 Keil MDK 或 CCS 打开 Example 下对应工程，整目录使用。',
        '依赖 libraries/zf_device、zf_driver、zf_common 三层库与 TI SDK。',
        '电机例程需配合逐飞母板与 HIP4082 驱动板使用。'
    ],
    'esp32': [
        '安装 ESP-IDF（官方 installer 或 vscode 插件），在示例目录执行 idf.py set-target esp32。',
        'idf.py build flash monitor 完成编译、烧录与串口监视。',
        '引脚由 menuconfig 里的 CONFIG_* 宏或示例源码定义，换板先改这里。'
    ],
    'pid': [
        '把 pid.c / pid.h 直接加入你的工程，不需要任何芯片专用依赖。',
        '在固定周期的定时器中断里调用一次 PID 计算，输入目标值与实测值。',
        '输出接 PWM 占空比或电机驱动；输出与积分都要限幅。'
    ],
    'sensors': [
        '驱动通过 I2C / 单总线读取，先实现对应的读写接口（read/write 回调或 HAL 函数）。',
        'SHT3x 需要 CRC 校验；BMP280 需要先读出厂校准参数；MPU6050 建议静止校准零偏。',
        '换算公式见「算法速览」中的温湿度 / 地磁 / 气压条目。'
    ],
    'vision': [
        '先把摄像头驱动跑通，确认能拿到一帧灰度图（MT9V03X / OV7670）。',
        '二值化后交给八邻域扫线，得到左右边线与中线；元素识别在边线基础上做。',
        '信标组用连通域统计面积与质心定位灯；PVC 组按行扫描赛道边线。'
    ],
}


def strip_comments(src):
    """去掉 C 注释，保留字符串/字符常量；文件头的版权块原样保留。"""
    # 找到第一段"代码"位置：跳过空白与前导注释块
    i = 0
    header_end = 0
    n = len(src)
    while i < n:
        ch = src[i]
        if ch in ' \t\r\n':
            i += 1
            continue
        if src.startswith('/*', i):
            j = src.find('*/', i + 2)
            if j < 0:
                header_end = n
                break
            header_end = j + 2
            i = header_end
            continue
        if src.startswith('//', i):
            j = src.find('\n', i)
            header_end = n if j < 0 else j + 1
            i = header_end
            continue
        break
    header_end = i
    out = [src[:header_end]]
    i = header_end
    state = None  # None | 'str' | 'chr' | 'line' | 'block'
    while i < n:
        ch = src[i]
        nxt = src[i + 1] if i + 1 < n else ''
        if state is None:
            if ch == '/' and nxt == '/':
                state = 'line'
                i += 2
                continue
            if ch == '/' and nxt == '*':
                state = 'block'
                i += 2
                continue
            if ch == '"':
                state = 'str'
                out.append(ch)
                i += 1
                continue
            if ch == "'":
                state = 'chr'
                out.append(ch)
                i += 1
                continue
            out.append(ch)
            i += 1
        elif state == 'line':
            if ch == '\n':
                out.append('\n')
                state = None
            i += 1
        elif state == 'block':
            if ch == '*' and nxt == '/':
                state = None
                i += 2
                continue
            if ch == '\n':
                out.append('\n')
            i += 1
        else:  # 字符串/字符常量
            out.append(ch)
            if ch == '\\':
                if i + 1 < n:
                    out.append(src[i + 1])
                    i += 2
                    continue
            elif (state == 'str' and ch == '"') or (state == 'chr' and ch == "'"):
                state = None
            i += 1
    text = ''.join(out)
    text = re.sub(r'\n{3,}', '\n\n', text)
    return text.rstrip() + '\n'


def read_text(path, encoding='utf-8'):
    blob = pathlib.Path(path).read_bytes()
    try:
        return blob.decode(encoding)
    except UnicodeDecodeError:
        return blob.decode('gb18030', 'replace')


def git_tree(repo_dir, path, limit=200):
    if not (WORK / repo_dir).exists():
        return []
    out = subprocess.run(['git', '-C', str(WORK / repo_dir), 'ls-tree', '-r', 'HEAD', '--name-only', '--', path],
                         capture_output=True, timeout=180)
    text = out.stdout.decode('utf-8', 'replace')
    lines = [l for l in text.splitlines() if l.strip()]
    prefix = path.rstrip('/') + '/'
    rel = [l[len(prefix):] if l.startswith(prefix) else l for l in lines]
    return rel[:limit]


def build_vendor(manifest):
    repos = {
        'stm32-hal': ('STM32CubeF1', None),
        'ti-mspm0': ('mspm0-sdk', None),
        'nxp-rt1180': ('mcux-sdk-examples', None),
    }
    by_target = {}
    for item in manifest['examples']:
        files = []
        for f in item['files']:
            text = read_text(ROOT / f['path'])
            files.append({
                'name': f['name'],
                'rel': f['name'],
                'path': f['path'],
                'upstream_path': f['upstream_path'],
                'url': f['url'],
                'blob_url': f['blob_url'],
                'bytes': f['bytes'],
                'sha256': f['sha256'],
                'text': text,
                'plain': strip_comments(text),
            })
        repo_dir = None
        repo = item['repo'].split('/')[-1]
        repo_dir = {'STM32CubeF1': 'STM32CubeF1', 'STM32CubeF4': 'STM32CubeF4',
                    'mspm0-sdk': 'mspm0', 'mcux-sdk-examples': 'mcux-sdk-examples'}.get(repo)
        tree = git_tree(repo_dir, item['project_path']) if repo_dir else []
        by_target.setdefault(item['target'], []).append({
            'topic': item['topic'],
            'title': TOPICS[item['topic']],
            'desc': DESC.get((item['target'], item['topic']), ''),
            'project_path': item['project_path'],
            'project_url': item['project_url'],
            'repo': item['repo'],
            'commit': item['commit'],
            'note': item.get('note'),
            'tree': tree,
            'files': files,
        })
    return by_target


def build_stc(stc):
    out = []
    for g in stc['topics']:
        files = []
        for f in g['files']:
            text = f['text']
            files.append({
                'name': f['name'],
                'rel': f['name'],
                'path': f['path'],
                'upstream_path': f['upstream_path'],
                'url': stc['zip_url'],
                'blob_url': stc['zip_url'],
                'bytes': f['bytes'],
                'sha256': f['sha256'],
                'text': text,
                'plain': strip_comments(text),
            })
        out.append({
            'topic': g['topic'],
            'title': TOPICS[g['topic']],
            'desc': DESC.get(('stc8h', g['topic']), ''),
            'project_path': g['inner'],
            'project_url': stc['zip_url'],
            'repo': 'STC 官方演示代码包',
            'commit': 'sha256:' + stc['zip_sha256'][:16],
            'note': '来自 STC-ISP 官方演示包；原始文件为 GBK/GB2312 编码，页面显示 UTF-8 转码文本。',
            'tree': g.get('tree', []),
            'files': files,
        })
    return out


def build_spl(spl):
    out = []
    for g in spl['topics']:
        files = []
        for f in g['files']:
            files.append({
                'name': f['name'], 'rel': f['name'], 'path': f['path'],
                'upstream_path': f['upstream_path'],
                'url': spl['zip'], 'blob_url': spl['zip'],
                'bytes': f['bytes'], 'sha256': f['sha256'],
                'text': f['text'], 'plain': strip_comments(f['text']),
            })
        out.append({
            'topic': g['topic'], 'title': TOPICS[g['topic']],
            'desc': DESC.get(('stm32-spl', g['topic']), ''),
            'project_path': g['inner'],
            'project_url': 'https://www.st.com/en/embedded-software/stsw-stm32054.html',
            'repo': 'STSW-STM32054（' + spl['zip'] + '）',
            'commit': 'sha256:' + spl['zip_sha256'][:16],
            'note': '来自 ST 官方标准外设库压缩包，未经改写。',
            'tree': [], 'files': files,
        })
    return out


def build_seekfree(sf):
    out = {}
    for t in sf['targets']:
        examples = []
        for ex in t['examples']:
            files = []
            for f in ex['files']:
                files.append({
                    'name': f['name'], 'rel': f.get('rel', f['name']), 'path': f['path'],
                    'upstream_path': f['upstream_path'],
                    'url': f'https://gitee.com/seekfree/{t["repo"]}/raw/master/{f["upstream_path"]}',
                    'blob_url': f'https://gitee.com/seekfree/{t["repo"]}/blob/master/{f["upstream_path"]}',
                    'bytes': f['bytes'], 'sha256': f['sha256'],
                    'text': f['text'], 'plain': strip_comments(f['text']),
                })
            examples.append({
                'topic': ex['topic'],
                'title': TOPICS[ex['topic']],
                'desc': DESC.get((t['id'], ex['topic']), ''),
                'project_path': ex['root'],
                'project_url': f'https://gitee.com/seekfree/{t["repo"]}/tree/master/{ex["root"]}',
                'repo': 'SeekFree/' + t['repo'],
                'commit': 'master',
                'note': '逐飞科技官方开源库源码，含中文注释；无注释版由官方原件机械去除注释生成。',
                'tree': ex['tree'],
                'files': files,
            })
        out[t['id']] = examples
    return out


def build_esp32(esp):
    out = []
    for g in esp['topics']:
        files = []
        for f in g['files']:
            files.append({
                'name': f['name'], 'rel': f.get('rel', f['name']), 'path': f['path'],
                'upstream_path': f['upstream_path'],
                'url': f['url'], 'blob_url': f['blob_url'],
                'bytes': f['bytes'], 'sha256': f['sha256'],
                'text': f['text'], 'plain': strip_comments(f['text']),
            })
        out.append({
            'topic': g['topic'],
            'title': TOPICS[g['topic']],
            'desc': DESC.get(('esp32', g['topic']), ''),
            'project_path': g['root'],
            'project_url': f'https://github.com/espressif/esp-idf/tree/{esp["commit"]}/{g["root"]}',
            'repo': 'espressif/esp-idf',
            'commit': esp['commit'],
            'note': 'ESP-IDF 官方示例，默认视图只保留代码，切「官方原件」可看逐字节原文。',
            'tree': g['tree'],
            'files': files,
        })
    return out


def main():
    DATA.mkdir(parents=True, exist_ok=True)
    manifest = json.loads((DATA / 'manifest.json').read_text(encoding='utf-8'))
    stc = json.loads((DATA / 'stc.json').read_text(encoding='utf-8'))
    sf = json.loads((DATA / 'seekfree.json').read_text(encoding='utf-8'))
    esp = json.loads((DATA / 'esp32.json').read_text(encoding='utf-8'))
    grouped = build_vendor(manifest)
    grouped['stc8h'] = build_stc(stc)
    grouped.update(build_seekfree(sf))
    grouped['esp32'] = build_esp32(esp)

    c1 = manifest['generated_from']['STMicroelectronics/STM32CubeF1']
    c4 = manifest['generated_from']['STMicroelectronics/STM32CubeF4']
    cti = manifest['generated_from']['TexasInstruments/mspm0-sdk']
    cnx = manifest['generated_from']['nxp-mcuxpresso/mcux-sdk-examples']

    targets = [
        {
            'id': 'stm32-hal', 'group': 'vendor', 'name': 'STM32', 'lib': 'HAL 库',
            'libTip': 'STM32Cube 硬件抽象层，CubeMX 生成工程时默认使用。',
            'chip': 'STM32F103RB-Nucleo / STM32F429ZI-Nucleo',
            'vendor': 'STMicroelectronics',
            'stack': 'STM32CubeF1 + STM32CubeF4（HAL + CMSIS）',
            'status': 'mirrored',
            'desc': '官方 HAL 例程：GPIO、定时器与串口取自 CubeF1（F103RB-Nucleo），PWM 取自 CubeF4（F429ZI-Nucleo），因为 F1 的 Nucleo 工程没有 PWM 示例。',
            'docs': [
                {'label': 'STM32CubeF1 仓库', 'url': 'https://github.com/STMicroelectronics/STM32CubeF1'},
                {'label': 'STM32CubeF4 仓库', 'url': 'https://github.com/STMicroelectronics/STM32CubeF4'},
                {'label': 'RM0008 参考手册', 'url': 'https://www.st.com/resource/en/reference_manual/rm0008-stm32f101xx-stm32f102xx-stm32f103xx-stm32f105xx-and-stm32f107xx-advanced-armbased-32bit-mcus-stmicroelectronics.pdf'},
            ],
            'provenance': {'CubeF1': c1, 'CubeF4': c4,
                           'license': 'sources/licenses/STM32CubeF1-Examples-LICENSE.md'},
            'examples': grouped.get('stm32-hal', []),
        },
        {
            'id': 'stm32-spl', 'group': 'vendor', 'name': 'STM32', 'lib': '标准外设库 SPL',
            'libTip': 'STM32F10x 标准外设库（StdPeriph_Lib），国内老工程常用。',
            'chip': 'STM32F10x 系列', 'vendor': 'STMicroelectronics',
            'stack': 'STM32F10x Standard Peripheral Library V3.5.0',
            'status': 'link-only',
            'desc': 'ST 只在官网以账号下载形式发布标准外设库（STSW-STM32054），没有公开代码仓库，本机也无法取得官方原件，因此这里不提供代码副本，只给官方入口与包内示例路径。',
            'docs': [
                {'label': 'STSW-STM32054 官方下载页', 'url': 'https://www.st.com/en/embedded-software/stsw-stm32054.html'},
                {'label': 'UM0427 标准外设库说明', 'url': 'https://www.st.com/resource/en/user_manual/um0427-stm32f101xx-and-stm32f103xx-standard-peripheral-library-stmicroelectronics.pdf'},
                {'label': 'RM0008 参考手册', 'url': 'https://www.st.com/resource/en/reference_manual/rm0008-stm32f101xx-stm32f102xx-stm32f103xx-stm32f105xx-and-stm32f107xx-advanced-armbased-32bit-mcus-stmicroelectronics.pdf'},
            ],
            'provenance': {'package': 'STSW-STM32054 V3.5.0', 'access': '需 ST 账号登录'},
            'examples': [],
            'splMap': [
                {'topic': 'GPIO 点灯', 'inner': 'Project/STM32F10x_StdPeriph_Examples/GPIO/GPIO_Toggle'},
                {'topic': '定时器', 'inner': 'Project/STM32F10x_StdPeriph_Examples/TIM/TIM_TimeBase'},
                {'topic': 'PWM 输出', 'inner': 'Project/STM32F10x_StdPeriph_Examples/TIM/PWM_Output'},
                {'topic': '串口通信', 'inner': 'Project/STM32F10x_StdPeriph_Examples/USART/USART_HyperTerminal'},
            ],
            'splNote': 'SPL 直接调用 STM32F10x_StdPeriph_Driver 的函数（GPIO_Init、TIM_TimeBaseInit），HAL 用句柄结构体（TIM_HandleTypeDef + HAL_TIM_Init）；两者不能在同一工程混用。',
        },
        {
            'id': 'ti-mspm0', 'group': 'vendor', 'name': 'TI MSPM0', 'lib': 'DriverLib',
            'libTip': 'TI MSPM0 SDK 的寄存器封装库，配合 SysConfig 生成配置。',
            'chip': 'LP-MSPM0G3507', 'vendor': 'Texas Instruments',
            'stack': 'MSPM0 SDK（DriverLib + SysConfig）', 'status': 'mirrored',
            'desc': '取自 TI 官方 mspm0-sdk 仓库的 DriverLib 例程，每条例程同时附带官方 .syscfg 配置。',
            'docs': [
                {'label': 'mspm0-sdk 仓库', 'url': 'https://github.com/TexasInstruments/mspm0-sdk'},
                {'label': 'MSPM0 SDK 下载', 'url': 'https://www.ti.com/tool/MSPM0-SDK'},
            ],
            'provenance': {'repo': 'TexasInstruments/mspm0-sdk', 'commit': cti},
            'examples': grouped.get('ti-mspm0', []),
        },
        {
            'id': 'stc8h', 'group': 'vendor', 'name': 'STC', 'lib': '官方演示代码',
            'libTip': '宏晶科技 STC-ISP 附带的官方演示代码包。',
            'chip': 'STC8H 系列', 'vendor': 'STC 宏晶科技',
            'stack': 'Keil C51 + STC8xxxx.H', 'status': 'mirrored',
            'desc': '取自 STC 官网发布的官方演示代码包 stc8g-8h-lib-demo-code-20220509.zip，每组例程都自带成套 .c/.h。',
            'docs': [
                {'label': 'STC 官方示例下载页', 'url': 'http://www.stcmicro.com/cn/slcx.html'},
                {'label': 'STC8H 数据手册', 'url': 'https://www.stcmicro.com/datasheet/STC8H-cn.pdf'},
            ],
            'provenance': {'zip': stc['zip_url'], 'sha256': stc['zip_sha256']},
            'examples': grouped.get('stc8h', []),
        },
        {
            'id': 'nxp-rt1180', 'group': 'vendor', 'name': 'RT11180（型号待确认）', 'lib': 'MCUXpresso SDK',
            'libTip': 'NXP 官方 SDK 与示例工程。', 'chip': 'MIMXRT1180（EVK-MIMXRT1180）',
            'vendor': 'NXP', 'stack': 'MCUXpresso SDK（CM33 核）', 'status': 'mirrored',
            'desc': 'NXP 产品目录里没有「RT11180」，最接近的是 i.MX RT1180。下面收录 RT1180 官方示例；若你要的是别的型号，我换成对应官方例程。',
            'docs': [
                {'label': 'mcux-sdk-examples 仓库', 'url': 'https://github.com/nxp-mcuxpresso/mcux-sdk-examples'},
                {'label': 'i.MX RT1180 产品页', 'url': 'https://www.nxp.com/products/IMX-RT1180'},
            ],
            'provenance': {'repo': 'nxp-mcuxpresso/mcux-sdk-examples', 'commit': cnx},
            'examples': grouped.get('nxp-rt1180', []),
        },
        {
            'id': 'nxp-rt1064', 'group': 'vendor', 'name': 'NXP RT1064', 'lib': 'MCUXpresso SDK',
            'libTip': 'NXP 官方 MCUXpresso SDK 示例（EVK-MIMXRT1064）。',
            'chip': 'MIMXRT1064（EVK-MIMXRT1064，Cortex-M7）',
            'vendor': 'NXP', 'stack': 'MCUXpresso SDK（Cortex-M7）', 'status': 'mirrored',
            'desc': '取自 NXP 官方 mcux-sdk-examples 的 evkmimxrt1064 示例：点灯、GPT 定时器、eFlexPWM、LPUART、GPIO 中断。',
            'docs': [
                {'label': 'mcux-sdk-examples 仓库', 'url': 'https://github.com/nxp-mcuxpresso/mcux-sdk-examples'},
                {'label': 'i.MX RT1064 产品页', 'url': 'https://www.nxp.com/products/IMX-RT1064'},
            ],
            'provenance': {'repo': 'nxp-mcuxpresso/mcux-sdk-examples', 'commit': cnx},
            'examples': grouped.get('nxp-rt1064', []),
        },
        {
            'id': 'esp32', 'group': 'vendor', 'name': 'ESP32', 'lib': 'ESP-IDF',
            'libTip': '乐鑫官方 ESP-IDF 框架，示例按外设分目录，含 CMake 工程。',
            'chip': 'ESP32 系列（ESP32 / S3 / C3 等）', 'vendor': 'Espressif 乐鑫',
            'stack': 'ESP-IDF + FreeRTOS', 'status': 'mirrored',
            'desc': '取自乐鑫官方 espressif/esp-idf 仓库的示例：点灯、PWM、定时器、串口、GPIO 中断、ADC、I2C、OLED。',
            'docs': [
                {'label': 'esp-idf 仓库', 'url': 'https://github.com/espressif/esp-idf'},
                {'label': 'ESP-IDF 编程指南', 'url': 'https://docs.espressif.com/projects/esp-idf/zh_CN/latest/esp32/'},
            ],
            'provenance': {'repo': 'espressif/esp-idf', 'commit': esp['commit']},
            'examples': grouped.get('esp32', []),
        },
        {
            'id': 'sf-stc8h', 'group': 'seekfree', 'name': '逐飞 STC8H8K64', 'lib': '逐飞开源库（C51）',
            'libTip': '逐飞科技官方开源库，面向智能车与竞赛开发，注释齐全。',
            'chip': 'STC8H8K64（逐飞核心板）', 'vendor': '逐飞科技 SeekFree',
            'stack': 'Keil C51 + Seekfree_STC8H8K64x_Opensource_Library', 'status': 'mirrored',
            'desc': '逐飞 STC8H8K64 官方开源库：点灯、PWM/电机、OLED 与 IMU963RA 九轴驱动，全部为逐飞官方源码（中文注释）。',
            'docs': [
                {'label': 'Gitee 官方仓库', 'url': 'https://gitee.com/seekfree/STC8H8K64_Library'},
                {'label': 'STC8H 数据手册', 'url': 'https://www.stcmicro.com/datasheet/STC8H-cn.pdf'},
            ],
            'provenance': {'repo': 'gitee.com/seekfree/STC8H8K64_Library', 'branch': 'master'},
            'examples': grouped.get('sf-stc8h', []),
        },
        {
            'id': 'sf-stc32g', 'group': 'seekfree', 'name': '逐飞 STC32G12K128', 'lib': '逐飞开源库（C251）',
            'libTip': '逐飞科技 STC32G 开源库，寄存器与库函数分层封装。',
            'chip': 'STC32G12K128（逐飞核心板 + 母板）', 'vendor': '逐飞科技 SeekFree',
            'stack': 'Keil C251 + Seekfree_STC32G12K128_Opensource_Library', 'status': 'mirrored',
            'desc': '逐飞 STC32G12K128 官方开源库：点灯、HIP4082 双电机、编码器测速、IMU963RA 例程。',
            'docs': [
                {'label': 'Gitee 官方仓库', 'url': 'https://gitee.com/seekfree/STC32G12K128_Library'},
                {'label': 'STC32G 数据手册', 'url': 'https://www.stcmicro.com/datasheet/STC32G-cn.pdf'},
            ],
            'provenance': {'repo': 'gitee.com/seekfree/STC32G12K128_Library', 'branch': 'master'},
            'examples': grouped.get('sf-stc32g', []),
        },
        {
            'id': 'sf-mspm0', 'group': 'seekfree', 'name': '逐飞 MSPM0G3507', 'lib': '逐飞开源库',
            'libTip': '逐飞科技 MSPM0G3507 开源库，基于 TI SDK 封装。',
            'chip': 'MSPM0G3507（逐飞核心板 + 母板）', 'vendor': '逐飞科技 SeekFree',
            'stack': 'Keil MDK / CCS + SeekFree_MSPM0G3507_Opensource_Library', 'status': 'mirrored',
            'desc': '逐飞 MSPM0G3507 官方开源库：点灯、PWM、HIP4082 单电机、OLED 与 IMU963RA 驱动。',
            'docs': [
                {'label': 'Gitee 官方仓库', 'url': 'https://gitee.com/seekfree/MSPM0G3507_Library'},
                {'label': 'TI MSPM0G3507 产品页', 'url': 'https://www.ti.com/product/MSPM0G3507'},
            ],
            'provenance': {'repo': 'gitee.com/seekfree/MSPM0G3507_Library', 'branch': 'master'},
            'examples': grouped.get('sf-mspm0', []),
        },
        {
            'id': 'sf-rt1064', 'group': 'seekfree', 'name': '逐飞 RT1064', 'lib': '逐飞开源库',
            'libTip': '逐飞科技 i.MX RT1064 开源库，智能车竞赛常用。',
            'chip': 'MIMXRT1064（逐飞核心板 + 母板）', 'vendor': '逐飞科技 SeekFree',
            'stack': 'Keil MDK / IAR + Seekfree_RT1064_Opensource_Library', 'status': 'mirrored',
            'desc': '逐飞 RT1064 官方开源库：点灯、PWM、编码器、IMU660RA、OLED、HIP4082 单电机、OV7725 摄像头采集。',
            'docs': [
                {'label': 'Gitee 官方仓库', 'url': 'https://gitee.com/seekfree/RT1064_Library'},
                {'label': 'i.MX RT1064 产品页', 'url': 'https://www.nxp.com/products/IMX-RT1064'},
            ],
            'provenance': {'repo': 'gitee.com/seekfree/RT1064_Library', 'branch': 'master'},
            'examples': grouped.get('sf-rt1064', []),
        },
    ]

    extra_path = DATA / 'extra.json'
    if extra_path.exists():
        extra = json.loads(extra_path.read_text(encoding='utf-8'))
        for t in extra['targets']:
            examples = []
            for ex in t['examples']:
                files = []
                for f in ex['files']:
                    files.append({
                        'name': f['name'], 'rel': f.get('rel', f['name']), 'path': f['path'],
                        'upstream_path': f['upstream_path'],
                        'url': f['url'], 'blob_url': f['blob_url'],
                        'bytes': f['bytes'], 'sha256': f['sha256'],
                        'text': f['text'], 'plain': strip_comments(f['text']),
                    })
                files.sort(key=lambda f: (
                    0 if f['name'].lower().startswith('main.') else 1,
                    0 if f['name'].rsplit('.', 1)[-1].lower() in ('c', 'cpp') else 1,
                    f['name'].lower()))
                examples.append({
                    'topic': ex['topic'], 'title': ex['title'], 'desc': ex['desc'],
                    'project_path': ex['project_path'], 'project_url': ex['project_url'],
                    'repo': ex['repo'], 'commit': ex['commit'],
                    'stars': ex.get('stars'), 'license': ex.get('license'),
                    'note': ex.get('note'), 'tree': ex.get('tree', []),
                    'setup': SETUP.get(t['id'], []), 'files': files,
                })
            targets.append({
                'id': t['id'], 'group': 'community', 'name': t['name'], 'lib': t['lib'],
                'libTip': '官方 SDK 没有通用实现，按 star 与可移植性挑选的开源库。',
                'chip': t['chip'], 'vendor': t['vendor'], 'stack': t['stack'],
                'status': 'mirrored', 'desc': t['desc'],
                'docs': [{'label': ex['repo'] + '（' + str(ex.get('stars', 0)) + '★）',
                          'url': 'https://github.com/' + ex['repo']}
                         for ex in t['examples']],
                'provenance': {'说明': '社区开源库，许可证随代码保留'},
                'examples': examples,
            })

    save_path = DATA / 'save.json'
    if save_path.exists():
        save = json.loads(save_path.read_text(encoding='utf-8'))

        def save_examples(items, tid):
            out = []
            for ex in items:
                files = []
                for f in ex['files']:
                    files.append({
                        'name': f['name'], 'rel': f.get('rel', f['name']), 'path': f['path'],
                        'upstream_path': f['upstream_path'],
                        'url': f['url'], 'blob_url': f['blob_url'],
                        'bytes': f['bytes'], 'sha256': f['sha256'],
                        'text': f['text'], 'plain': strip_comments(f['text']),
                    })
                files.sort(key=lambda f: (
                    0 if f['name'].lower().startswith('main.') else 1,
                    0 if f['name'].rsplit('.', 1)[-1].lower() in ('c', 'h') else 1,
                    f['name'].lower()))
                out.append({
                    'topic': ex['topic'], 'title': ex['title'], 'desc': ex['desc'],
                    'project_path': ex['project_path'], 'project_url': ex['project_url'],
                    'repo': ex['repo'], 'commit': ex['commit'],
                    'stars': ex.get('stars'), 'license': ex.get('license'),
                    'note': ex.get('note'), 'tree': ex.get('tree', []),
                    'setup': SETUP.get(tid, []), 'files': files,
                })
            return out

        byid = {t['id']: t for t in targets}
        for tid, items in save.get('examples', {}).items():
            t = byid.get(tid)
            if not t:
                continue
            have = {e['topic'] for e in t['examples']}
            t['examples'].extend(save_examples([i for i in items if i['topic'] not in have], tid))
        for nt in save.get('newTargets', []):
            if nt['id'] in byid:
                continue
            targets.append({
                'id': nt['id'], 'group': 'seekfree', 'name': nt['name'], 'lib': nt['lib'],
                'libTip': '逐飞科技官方开源库，智能车竞赛常用。',
                'chip': nt['chip'], 'vendor': nt['vendor'], 'stack': nt['stack'],
                'status': 'mirrored', 'desc': nt['desc'], 'docs': nt['docs'],
                'provenance': {'repo': 'gitee.com/seekfree/TC264_Library', 'branch': 'master'},
                'examples': save_examples(nt['examples'], nt['id']),
            })

    vis_path = DATA / 'vision.json'
    if vis_path.exists():
        vis = json.loads(vis_path.read_text(encoding='utf-8'))['target']
        examples = []
        for ex in vis['examples']:
            files = []
            for f in ex['files']:
                files.append({
                    'name': f['name'], 'rel': f.get('rel', f['name']), 'path': f['path'],
                    'upstream_path': f['upstream_path'],
                    'url': f['url'], 'blob_url': f['blob_url'],
                    'bytes': f['bytes'], 'sha256': f['sha256'],
                    'text': f['text'], 'plain': strip_comments(f['text']),
                })
            files.sort(key=lambda f: (
                0 if f['name'].lower().startswith('main.') else 1,
                0 if f['name'].rsplit('.', 1)[-1].lower() == 'c' else 1,
                f['name'].lower()))
            examples.append({
                'topic': ex['topic'], 'title': ex['title'], 'desc': ex['desc'],
                'project_path': ex['project_path'], 'project_url': ex['project_url'],
                'repo': ex['repo'], 'commit': ex['commit'],
                'stars': ex.get('stars'), 'license': ex.get('license'),
                'note': ex.get('note'), 'tree': ex.get('tree', []),
                'setup': SETUP.get('vision', []), 'files': files,
            })
        targets.append({
            'id': vis['id'], 'group': 'community', 'name': vis['name'], 'lib': vis['lib'],
            'libTip': '智能车竞赛里最常见的几份开源视觉实现。',
            'chip': vis['chip'], 'vendor': vis['vendor'], 'stack': vis['stack'],
            'status': 'mirrored', 'desc': vis['desc'],
            'docs': list({ex['repo']: {'label': ex['repo'] + '（' + str(ex.get('stars', 0)) + '★）',
                                       'url': 'https://github.com/' + ex['repo']}
                          for ex in vis['examples']}.values()),
            'provenance': {'说明': '社区开源项目，许可证随代码保留'},
            'examples': examples,
        })

    spl_path = DATA / 'spl.json'
    if spl_path.exists():
        spl = json.loads(spl_path.read_text(encoding='utf-8'))
        if spl.get('topics'):
            for t in targets:
                if t['id'] == 'stm32-spl':
                    t['status'] = 'mirrored'
                    t['desc'] = '取自 ST 官方标准外设库 ' + spl['zip'] + ' 的示例，文件与官方包逐字节一致。'
                    t['examples'] = build_spl(spl)

    for t in targets:
        for ex in t['examples']:
            ex.setdefault('setup', SETUP.get(t['id'], []))
            ex['files'].sort(key=lambda f: (
                0 if f['name'].lower().startswith('main.') else 1,
                0 if f['name'].rsplit('.', 1)[-1].lower() == 'c' else 1,
                f['name'].lower()))

    payload = {'targets': targets, 'generated_from': manifest['generated_from'],
               'licenses': manifest.get('licenses', [])}
    if extra_path.exists():
        payload['candidates'] = json.loads(extra_path.read_text(encoding='utf-8')).get('candidates', [])
    body = json.dumps(payload, ensure_ascii=False, separators=(',', ':'))
    (DATA / 'catalog.js').write_text(
        '/* 由 tools/build_catalog.py 生成，请勿手改。 */\n'
        'window.MCU_TARGETS = ' + body + ';\n', encoding='utf-8')
    print('catalog.js', round((DATA / 'catalog.js').stat().st_size / 1024, 1), 'KB')
    for t in targets:
        print(' ', t['id'], t['status'], len(t['examples']),
              sum(len(e['files']) for e in t['examples']), 'files',
              sum(len(e['tree']) for e in t['examples']), 'tree entries')


if __name__ == '__main__':
    main()
