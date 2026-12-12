# 芯知 · 嵌入式速查

纯静态中文嵌入式速查站。可本地用，也可直接挂到任何静态托管对外分享。

- **首页**：整块 PCB 风格的入口页（芯片居中、九宫格芯片座、功能焊盘），点进去才是内容
- **知识速查**：29 个知识点，每个都有「精简 / 详细 / 小白板」三种深度
- **算法速览**：单环 PID、串级 PID（含如何嵌套）、电机测速、OLED、IMU、温湿度 / 地磁 / 气压
- **官方代码库**：11 个芯片/库分组 + PID + 传感器 + 视觉，共 **70 个模块**，芯片页是功能目录，每个模块单独一页
- **引脚图**：点芯片引脚即看可配置功能（STM32F103C8T6 全 48 脚、ESP32 GPIO 表）
- **代码三视图**：精简代码 / **中文注释** / 官方原件，一键切换
- **配色**：全站统一为近黑 + 青（#22d3ee）+ 琥珀（#fbbf24），深浅两套可切换

## 1. 访问

**线上地址（GitHub Pages，推代码自动更新）**

<https://cirtyes.github.io/xinzhi-embedded-reference/>

仓库：<https://github.com/Cirtyes/xinzhi-embedded-reference>

**本地预览**

```bash
python -m http.server 8080 --bind 0.0.0.0 --directory .
```

- 本机：<http://127.0.0.1:8080/>
- 局域网：`http://<本机IPv4>:8080/`

**部署到别处**：整个目录就是静态站点，没有后端、不用构建。

- GitHub Pages：仓库已带 `.github/workflows/pages.yml`，推到 `main` 自动发布；也可在 Settings → Pages 里选分支根目录
- Gitee Pages / Netlify / Vercel / Cloudflare Pages：直接指向本仓库，构建命令留空，输出目录填 `.`（或 `/`）
- 放到任意服务器：把 `index.html`、`assets/`、`data/` 三个部分拷过去即可（`examples/`、`tools/`、`design/` 只在开发时需要）

## 2. 页面结构

```
首页（PCB 板）──┬─ 芯片 U1（品牌）／左右引线到 知识 / 代码
               ├─ 三个功能焊盘：知识速查 · 官方代码库 · 算法与公式
               ├─ 九个芯片座：STM32 HAL/SPL、TI、STC、ESP32、NXP、逐飞 ×3
               └─ 快捷入口：开漏输出、串级 PID、OLED 显存、编码器测速

知识速查 ─┬─ 算法速览（公式卡片）→ 弹窗看完整原理与整定步骤
          └─ 29 个知识点（精简 / 详细 / 小白板）

官方代码库 ─ 芯片列表（13 组）
             └─ 芯片页 = 功能目录（每个功能一行：模块名 + 说明 + 文件数）
                  └─ 模块页 = 单独一页：原理条 + 完整工程目录 + 文件标签 + 代码 + 上/下一模块

引脚图 ─ 芯片切换 → 封装图 → 点引脚 → 右侧显示该脚全部可配置功能
```

首页是 `#/home`，打开站点默认落在这里；点任意入口才进入内容页。`data/` 与 `tools/` 的设计草稿留在 `design/` 里，方便回溯。

## 3. 官方代码库：9 个分组

| 分组 | 开发库 | 芯片 / 板卡 | 模块 |
| --- | --- | --- | --- |
| STM32 · **HAL 库** | STM32Cube HAL | F103RB-Nucleo、F429ZI-Nucleo | 点灯 / 定时器 / 串口 / PWM / I2C / SPI / RTC / Flash / 窗口看门狗 / **FreeRTOS 双任务** |
| STM32 · **标准外设库 SPL** | STM32F10x StdPeriph V3.5.0 | STM32F10x | 仅官方入口（见 §6） |
| TI MSPM0 | MSPM0 SDK（DriverLib） | LP-MSPM0G3507 | 点灯 / 定时器 / PWM / 串口 / ADC / SPI |
| STC | STC 官方演示代码 | STC8H | 点灯 / **跑马灯** / **呼吸灯** / 定时器 / 串口 / **双串口** / PWM / **PWM5~8** / ADC / 外部中断 / **EEPROM** |
| **ESP32** | ESP-IDF | ESP32 系列（S3/C3 等） | 点灯 / **呼吸灯（LEDC fade）** / PWM / 定时器 / 串口 / 外部中断 / ADC / I2C / OLED |
| NXP RT1180 | MCUXpresso SDK | EVK-MIMXRT1180 | 点灯 / 定时器 / PWM / 串口 / I2C |
| **逐飞** STC8H8K64 | 逐飞开源库（C51） | STC8H8K64 核心板 | 点灯 / 电机 / **按键** / **外部中断** / **周期中断** / **ADC** / OLED / IMU963RA |
| **逐飞** STC32G12K128 | 逐飞开源库（C251） | STC32G 核心板 + 母板 | 点灯 / 电机 / 编码器 / IMU963RA |
| **逐飞** MSPM0G3507 | 逐飞开源库 | MSPM0G3507 核心板 + 母板 | 点灯 / PWM / 电机 / OLED / IMU963RA |
| **PID 控制器** | 社区开源（C） | 与平台无关 | pms67/PID（952★）· Majid/PID（242★）· saxbophone/pid（209★） |
| **传感器驱动** | 厂商 + 社区 | SHT3x / BMP280 / MPU6050 / DHT22 | SHT3x（Sensirion 官方）· BMP280（LibDriver）· MPU6050（含卡尔曼）· DHT22（ESP-IDF） |
| **机器视觉（智能车）** | 开源视觉算法 | MT9V03X / OV7670 | 大津法二值化 · 八邻域扫线 · 光电信标 · PVC 赛道 · OV7670 驱动 |

合计 **13 个分组、70 个模块、259 个源文件**。

### 引脚图

`#/pinout` 页面按封装画出芯片：**点击任一脚**在右侧显示该脚的全部可配置功能（GPIO / ADC / 定时器 / 串口 / SPI / I2C / USB / CAN / 调试），并标注默认复用与限制。

- **STM32F103C8T6（LQFP48）**：48 脚全部收录，含电源与 BOOT 脚
- **ESP32（WROOM-32）**：按 GPIO 编号列出 ADC / 触摸 / strapping 与「仅输入」限制

数据按数据手册整理，页面标注「常用功能」，完整复用表以官方手册为准（每页有手册直链）。

> 官方 SDK 没有通用 PID 与大部分传感器驱动，按你的要求从 GitHub 取了评分最高、可行性最好的实现，页面上列出候选表（star / 许可 / 备注），当前收录每类的第一名。串级 PID 的「怎么嵌套」写在算法速览里。

### 代码三视图

| 视图 | 内容 |
| --- | --- |
| 精简代码（默认） | 去掉注释与文件头，只留代码，顶部两行中文来源说明 |
| **中文注释** | 逐行讲解：宏定义、变量定义、函数定义、关键 API 各一条中文说明，代码一字不改 |
| 官方原件 | 逐字节原文，含版权头与原注释 |

中文注释细化到：

- **每个 `#define`**：按宏名里的关键片段解释（如 `LEDC_HS_TIMER` → 定时器、`LEDC_HS_CH0_CHANNEL` → 通道号）
- **每个变量定义**：类型中文 + 用途（如 `uint8_t aTxBuffer[]` → 8 位无符号，缓冲区；`__IO uint32_t UserButtonStatus` → 32 位无符号，按键）
- **每个函数定义**：作用说明，常见函数（`main`、`SystemClock_Config`、`HAL_*_Init`）给出专门解释
- **关键 API 调用**：`HAL_GPIO_TogglePin`、`DL_TimerG_startCounter`、`espressif` 系列、逐飞 `pwm_duty` 等

同一句注释不会刷屏：`#include`、`#define` 只讲一次，同名标识符只讲第一次。分享时可直接锁定视图：`/?mode=annot#/code/esp32/breath`。

### 完整工程目录

每个模块页顶部可展开「完整目录」，列出该官方工程在仓库里的全部文件（含 `CMakeLists.txt`、`.uvproj`、链接脚本、`sdkconfig`），并标出已收录文件与当前查看文件。数据来自真实仓库树：GitHub 用 `git ls-tree`，Gitee 用官方 API，STC 读官方 zip。

## 4. 更新维护

改内容只动这两处，然后重建数据：

- `data/knowledge.js`：知识点（三种深度）
- `data/algorithms.js`：算法公式与整定步骤

```bash
python tools/build.py      # 一键：抓示例 → 解包 STC → 逐飞 → ESP32 → 生成 catalog.js
python -m http.server 8080 --bind 0.0.0.0
```

只想重建数据、不重新下载：

```bash
python tools/build_catalog.py
```

校验与自检：

```bash
python tools/verify.py        # 152 个文件 sha256 全部重算
node   tools/smoke_test.js    # 渲染 / 搜索 / 收藏 / 层级返回 / 算法弹窗 / 关联链接
```

## 5. 收录规则

1. 固件代码只收厂商 / 逐飞官方原始文件，逐字节保存，不改写、不拼接。
2. 精简视图是**显示层**处理：去注释、去文件头，代码逻辑不变；原件始终可切换查看。
3. 每个文件记录上游仓库、提交、原始路径、字节数、`sha256`。
4. 官方没有例程的（如 PID 模块、温湿度 / 地磁 / 气压驱动），只给公式与流程，不写自制驱动。
5. 本站自己写的注释一律中文。

## 6. 两个待确认项

- **SPL**：ST 只提供登录下载（STSW-STM32054），页面给官方入口与包内示例路径。把官方 zip 放进 `_vendor/` 后执行 `python tools/import_spl.py && python tools/build_catalog.py` 即可补全。
- **RT11180**：NXP 没有这个型号，当前用 i.MX RT1180 官方示例替代并标注「型号待确认」。

## 7. 目录结构

```
index.html                 页面骨架
assets/style.css           样式（深/浅主题）
assets/app.js              交互逻辑（无依赖，注释为中文）
data/knowledge.js          29 个知识点 × 3 深度
data/algorithms.js         8 条算法：公式 / 原理 / 整定步骤
data/catalog.js            构建产物（模块、目录树、精简/原件正文、来源）
examples/                  官方原件（逐字节）
tools/build.py             一键重建
tools/build_examples.py    STM32 / TI / NXP
tools/build_stc.py         STC 官方 zip
tools/build_seekfree.py    逐飞三系列（Gitee）
tools/build_esp32.py       ESP-IDF 示例
tools/build_catalog.py     汇总并生成 catalog.js
tools/import_spl.py        导入 ST 官方 SPL（可选）
tools/verify.py            完整性校验
tools/smoke_test.js        前端自检
_vendor/                   STC 官方 zip（11.5 MB）
_work/                     官方仓库 blobless 克隆缓存（重建目录树用）
```

## 8. 已知边界

- 代码只做源码级核对（来源、提交、字节、许可），未在硬件上实测；引脚与极性请自行核对。
- 逐飞库按逐飞核心板 / 母板设计；ESP-IDF 示例的引脚由 `menuconfig` / 源码宏决定。
- 串级 PID、温湿度 / 地磁 / 气压驱动：官方库确实没有现成示例，因此只给公式与流程。
- MSPM0 的 `ti_msp_dl_config.c/.h` 由 SysConfig 生成，官方仓库不存生成文件。
- STC 原件为 GBK，页面显示 UTF-8 转码文本，磁盘文件仍是原始字节。
