# 芯知 · 嵌入式速查

纯静态中文嵌入式速查站。可本地用，也可直接挂到任何静态托管对外分享。

- **首页**：整块 PCB 风格的入口页（芯片居中、功能焊盘、芯片座），点进去才是内容
- **知识速查**：34 个知识点，每个都有「精简 / 详细 / 小白板」三种深度
- **全局搜索**：首页搜索框跨知识 / 算法 / 模块 / 文件 / 引脚一起搜，支持 `?q=` 直链
- **算法速览**：单环 PID、串级 PID（含如何嵌套）、电机测速、OLED、IMU、温湿度 / 地磁 / 气压
- **官方代码库**：15 个分组、**97 个模块**，芯片页是功能目录，每个模块单独一页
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
               ├─ 芯片座：15 个分组
               ├─ 全局搜索框：跨知识 / 算法 / 模块 / 文件 / 引脚
               └─ 快捷入口：开漏输出、串级 PID、OLED 显存、编码器测速

知识速查 ─┬─ 算法速览（公式卡片）→ 弹窗看完整原理与整定步骤
          └─ 34 个知识点（精简 / 详细 / 小白板）

官方代码库 ─ 芯片列表（15 组）
             └─ 芯片页 = 功能目录（每个功能一行：模块名 + 说明 + 文件数）
                  └─ 模块页 = 单独一页：原理条 + 完整工程目录 + 文件标签 + 代码 + 上/下一模块

引脚图 ─ 芯片切换 → 封装图 → 点引脚 → 右侧显示该脚全部可配置功能
```

首页是 `#/home`，打开站点默认落在这里；点任意入口才进入内容页。`design/` 里保留了早期设计草稿。

## 3. 官方代码库：15 个分组

| 分组 | 开发库 | 芯片 / 板卡 | 模块 |
| --- | --- | --- | --- |
| STM32 · **HAL 库** | STM32Cube HAL | F103RB-Nucleo、F429ZI-Nucleo | 点灯 / 定时器 / 串口 / PWM / I2C / SPI / RTC / Flash / 窗口看门狗 / **FreeRTOS 双任务** / **EEPROM 模拟** |
| STM32 · **标准外设库 SPL** | STM32F10x StdPeriph V3.5.0 | STM32F10x | 仅官方入口（见 §6） |
| TI MSPM0 | MSPM0 SDK（DriverLib） | LP-MSPM0G3507 | 点灯 / 定时器 / PWM / 串口 / ADC / SPI / **Flash（flashctl）** |
| STC | STC 官方演示代码 | STC8H | 点灯 / 跑马灯 / 呼吸灯 / 定时器 / 串口 / 双串口 / PWM / PWM5~8 / ADC / 外部中断 / EEPROM |
| **ESP32** | ESP-IDF | ESP32 系列 | 点灯 / 呼吸灯 / PWM / 定时器 / 串口 / 外部中断 / ADC / I2C / OLED / **NVS** |
| NXP RT1180 | MCUXpresso SDK | EVK-MIMXRT1180 | 点灯 / 定时器 / PWM / 串口 / I2C / **FlexSPI NOR Flash** |
| **逐飞** STC8H8K64 | 逐飞开源库（C51） | STC8H8K64 | 点灯 / 电机 / 按键 / 外部中断 / 周期中断 / ADC / OLED / IMU963RA / **EEPROM** |
| **逐飞** STC32G12K128 | 逐飞开源库（C251） | STC32G | 点灯 / 电机 / 编码器 / IMU963RA / **Flash** |
| **逐飞** MSPM0G3507 | 逐飞开源库 | MSPM0G3507 | 点灯 / PWM / 电机 / OLED / IMU963RA / **Flash** |
| **PID 控制器** | 社区开源（C） | 与平台无关 | pms67/PID（952★）· Majid/PID（242★）· saxbophone/pid（209★） |
| **传感器驱动** | 厂商 + 社区 | SHT3x / BMP280 / MPU6050 / DHT22 | Sensirion 官方 embedded-sht · LibDriver BMP280 · MPU6050（含卡尔曼）· DHT22（ESP-IDF） |
| **机器视觉（智能车）** | 开源视觉算法 | MT9V03X / OV7670 | 大津法二值化 · 八邻域扫线 · 光电信标 · PVC 赛道 · OV7670 驱动 |
| **NXP RT1064** | MCUXpresso SDK（官方） | EVK-MIMXRT1064（Cortex-M7） | 点灯 / GPT 定时器 / eFlexPWM / LPUART / GPIO 中断 |
| **逐飞 RT1064** | 逐飞开源库 | RT1064 核心板 + 母板 | 点灯 / PWM / 编码器 / IMU660RA / OLED / HIP4082 单电机 / OV7725 摄像头 / **Flash 读写** |
| **逐飞 TC264** | 逐飞开源库（ADS） | TC264 核心板（TriCore 双核） | 点灯 / PWM / 编码器 / ADC / 周期中断 / **EEPROM** |

合计 **15 个分组、97 个模块、361 个源文件**。

> 掉电保存（每个平台都有官方实现）：STM32 EEPROM_Emulation + FLASH、TI flashctl、STC8H EEPROM、ESP-IDF NVS、NXP RT1180/RT1064 FlexSPI NOR Flash、逐飞 STC8H EEPROM、逐飞 STC32G/MSPM0/RT1064 Flash、逐飞 TC264 EEPROM。配套算法「掉电保存与恢复」（双缓冲 + 序号 + CRC，任何时刻断电都能读回上一份完整数据）。

> 官方 SDK 没有的（通用 PID、多数传感器驱动、智能车视觉算法），按 star 与可行性从 GitHub 选取，页面附候选表（star / 许可 / 备注），当前收录每类第一。

### 引脚图

`#/pinout` 页面按封装画出芯片：**点击任一脚**，右侧显示该脚的全部可配置功能（GPIO / ADC / 定时器 / 串口 / SPI / I2C / USB / CAN / 调试），并标注默认复用与限制。

- **STM32F103C8T6（LQFP48）**：48 脚全收录，含电源与 BOOT
- **ESP32（WROOM-32）**：按 GPIO 编号列出 ADC / 触摸 / strapping 与「仅输入」限制

数据按数据手册整理，页面标注「常用功能」，完整复用表以官方手册为准（每页有手册直链）。

### 代码三视图

| 视图 | 内容 |
| --- | --- |
| 精简代码（默认） | 去掉注释与文件头，只留代码，顶部两行中文来源说明 |
| **中文注释** | 逐行讲解：宏定义、变量定义、函数定义、关键 API 各一条中文说明，代码一字不改 |
| 官方原件 | 逐字节原文，含版权头与原注释 |

分享时可直接锁定视图：`/?mode=annot#/code/esp32/breath`。

## 4. 更新维护

改内容只动这两处，然后重建数据：

- `data/knowledge.js`：知识点（三种深度）
- `data/algorithms.js`：算法公式与整定步骤

```bash
python tools/build.py      # 一键：官方示例 → STC → 逐飞 → ESP32 → 社区 PID/传感器 → 视觉 → catalog.js
python tools/build_catalog.py   # 只重建数据，不重新下载
```

校验与自检：

```bash
python tools/verify.py        # 361 个文件 sha256 全部重算
node   tools/smoke_test.js    # 渲染 / 搜索 / 收藏 / 层级返回 / 算法弹窗 / 关联链接
```

## 5. 收录规则

1. 固件代码优先收厂商 / 逐飞官方原件，逐字节保存，不改写、不拼接。
2. 官方没有的，从开源社区按 star 与可行性挑选，页面注明仓库、star、许可证。
3. 精简视图是**显示层**处理：去注释、去文件头，代码逻辑不变；原件始终可切换查看。
4. 每个文件记录上游仓库、提交、原始路径、字节数、`sha256`。
5. 本站自己写的注释一律中文。

## 6. 两个待确认项

- **SPL**：ST 只提供登录下载（STSW-STM32054），页面给官方入口与包内示例路径。把官方 zip 放进 `_vendor/` 后执行 `python tools/import_spl.py && python tools/build_catalog.py` 即可补全。
- **RT11180**：NXP 没有这个型号，当前用 i.MX RT1180 官方示例替代并标注「型号待确认」。

## 7. 目录结构

```
index.html                 页面骨架
assets/style.css           样式（深浅两套主题）
assets/app.js              交互逻辑（无依赖，注释为中文）
data/knowledge.js          34 个知识点 × 3 深度
data/algorithms.js         14 条算法：公式 / 原理 / 整定步骤
data/pinout.js             引脚数据（STM32F103C8T6 / ESP32）
data/catalog.js            构建产物（模块、目录树、三视图正文、来源）
examples/                  官方与社区源码（逐字节）
tools/build.py             一键重建
tools/build_examples.py    STM32 / TI / NXP
tools/build_stc.py         STC 官方 zip
tools/build_seekfree.py    逐飞三系列（Gitee）
tools/build_esp32.py       ESP-IDF 示例
tools/build_extra.py       社区 PID 与传感器驱动
tools/build_vision.py      智能车视觉算法
tools/build_save.py        增量抓取各平台掉电保存例程与逐飞 TC264 分组
tools/build_catalog.py     汇总并生成 catalog.js
tools/import_spl.py        导入 ST 官方 SPL（可选）
tools/verify.py            完整性校验
tools/smoke_test.js        前端自检
design/                    首页设计草稿
_vendor/                   STC 官方 zip（11.5 MB，不入库）
_work/                     官方仓库克隆缓存（不入库）
```

## 8. 已知边界

- 代码只做源码级核对（来源、提交、字节、许可），未在硬件上实测；引脚与极性请自行核对。
- 视觉代码多来自 TC264 / STM32 平台，移植到其它芯片需替换摄像头驱动与图像数组。
- 串级 PID 是结构而非库函数：用两份单环实现串联，见算法速览「串级 PID 怎么嵌套」。
- GPL-3.0 的 MPU6050 库已在页面标注许可，商用需注意。
- MSPM0 的 `ti_msp_dl_config.c/.h` 由 SysConfig 生成，官方仓库不存生成文件。
- STC 与部分视觉源码为 GBK，页面显示 UTF-8 转码文本，磁盘文件仍是原始字节。
- 引脚数据为「常用复用」，与官方手册可能有出入，以手册为准。
