# 主控联调 · 协议 V3

**状态**：已在电脑上把 `hil.c` 和 `tracker.c` 编译成独立进程，并经双向管道跑完方案一预赛 1；还测试了流分段、错误序号、错误校验、应答超时。未实测实体串口板、电平、驱动或实时吞吐。无设备可点「工程台 → 主控联调 → 软件回环自检」，这只验证浏览器里的模拟链路。

## 准备

1. 使用专用测试主控，断开实车电机供电，不连接执行器。`hil.c` 只做报文解析和算法决策，不控制真实电机。不要选择不相关的串口设备。板上 UART 使用匹配电平的串口适配器和共地，或使用开发板自己的 USB 虚拟串口。
2. 将 `hil.c`、`tracker.c`、`tracker.h` 加入自己的工程，使用 C99 和标准库，不定义 `HIL_HOST`。自行实现串口初始化和收发。将一整行 ASCII（以 LF 结束）存入可写、NUL 结尾的 `char line[512]`，超长行丢弃至下个 LF，在主循环调用下方接口。解析过程会改写输入；回包是 `out` 的前 `n` 字节，不发 NUL，不混入调试输出。板上需有可用的 `strtol`、`snprintf` 和足够栈空间。

```c
#include <stddef.h>
int hil_line(char *line, char *out, size_t size);
/* 数据收齐一行后，在主循环执行 */
char out[80];
int n = hil_line(line, out, sizeof out);
if (n > 0) uart_write(out, (size_t)n);  /* 替换为板级发送接口 */
```

3. 在提供 Web Serial 的桌面浏览器打开页面，进入「工程台 → 主控联调 → 连接并复位」，手动选择测试板。串口 921600 baud、8N1、无流控。等待主控启动后点「开始仿真」。每个有效应答推进 5 ms 仿真时间，等待期间仿真冻结，因此不承诺达到 200 次/真实秒。物理、轮速 PID 和虚拟 PWM 在电脑上，板上接管上层追光。切回 JS / C / 手动或在联调页点「断开」可退出。

## 线协议

每行由 ASCII 正文、`*`、两位小写十六进制校验和与 LF 组成。校验为正文每个字节从 0 起依次异或，不包括 `*` 和换行。字段均为十进制整数。每次仅一个未完成请求。

```text
S,id,tick,age,um,vmax,gain,encL,encR,gYaw,gPitch,gRoll,aForward,aRight,aUp,n[,u,v,area]...*hh
C,id,v,w*hh
```

- `id` 是本次串口连接递增请求号，回包必须原样返回。`tick` 为仿真控制周期序号，0 表示重置追光状态。暂停后可能重复请求同一 tick，应重用上次结果但更新 id。`age` 为图像帧龄 ms，-1 表示无有效图像，须回零速，电脑也会强制置零。
- `um` 是上周期左右轮平均位移（微米），`vmax` 单位 mm/s，`gain` 放大 1000。`encL/R` 为左右轮累计有符号计数。三个角速率单位为千分之一度每秒，三轴加速度为 mm/s²。`n` 为 0–16 个有效光斑，后接 n 组质心（百分之一像素）和面积（像素数），无信标编号、球心真实位置或未来灯序。
- 返回目标纵速 `v`（mm/s，绝对值不超过 vmax）和右转为正的角速度 `w`（mrad/s，绝对值 ≤ 3000）。错误、错序、超限回包均不推进仿真；等待有效回包超过 500 ms 或链路异常则停止练习。不是真实车辆的安全停车机制。

## 无实体板的独立 C 进程验证

在 `beacon-sim` 下，安装 GCC 和 Node 后执行：

```powershell
gcc -std=c99 -O2 -Wall -Wextra -pedantic -DHIL_HOST controller/hil.c controller/tracker.c -o hil-host.exe
node test/hil-host.js ./hil-host.exe
```

管道自测仅运行自己编译的程序。输出 `result: done` 且 `hits: 14` 表示整场模拟通过。报文做整数缩放和四舍五入，成绩不要求和直接调用 WASM 完全相同。
