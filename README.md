# 方舟额度看板 / Ark usage HUD

在 DeepSeek Harness 右下角常驻一个额度胶囊，显示：

- 本月 Token 用量
- Agent Plan 月周期剩余额度
- 火山引擎账户可用余额
- 免费推理额度（展开面板）

点击胶囊展开明细：5 小时 / 周 / 月周期的使用进度与重置时间、Coding Plan 百分比、Token 输入输出与缓存命中、本月模型排行、免费额度覆盖模型数。数据每 60 秒自动刷新，面板内也可手动刷新。

## 数据来源

插件通过随包附带的 Ark CLI 读取本机 `~/.arkcli` 登录配置：

| 指标 | 命令 |
|---|---|
| 本月 Token 用量 | `arkcli usage stats --start <month> --end <today> --by model` |
| 套餐周期额度 | `arkcli usage plan` |
| 账户余额 | `arkcli api billing.query_balance_acct` |
| 免费推理额度 | `arkcli usage balance --type free-quota` |

Host 侧注册 `GET /ark-usage` 只读路由，直接 HTTP 请求必须通过 DSH 的 Host、Origin 和浏览器登录校验；由宿主认证的 IPC 读取使用其已授权的 Peer。即使 DSH 绑定到局域网地址，未登录请求也不能读取账户数据。插件不会保存或转发 API Key；实际网络请求由 Ark CLI 直接发往火山引擎。CLI 子进程只接收运行所需的环境变量以及 `ARK_*`、`ARKCLI_*`、`VOLC_*`、`VOLCENGINE_*` 配置，不继承其他模型或 DSH 凭证。强制刷新有 15 秒间隔限制。

## 安装与位置

- 右下角浮层来自 `shell.overlay`，打开 Harness 即出现。
- 首次加载失败时胶囊显示“方舟数据不可用”，展开后可查看错误并重试；已有数据时刷新失败会保留上次成功的数据并显示“刷新失败”警告。
- PowerShell 环境变量 `ARKCLI_PATH` 可覆盖 CLI 路径；未设置时插件会把随包 `bin/arkcli.exe` 暂存到系统临时目录后再执行（DSH 不允许从工作区直接运行的二进制写入用户目录状态）。

## 限制

- 套餐额度与 Token 用量不是同一单位；套餐“剩余额度”显示的是 Agent Plan 的额度单位，不是 Token 数。
- 月额度按订阅周期重置（界面显示重置日期），可能不等于自然月。
- 数据刷新依赖 Ark CLI 登录状态与火山引擎接口可用性；CLI 调用失败时保留上次成功的数据并显示部分数据警告。
- 随包附带的 CLI 为 Windows x64 二进制；其他平台需自行提供 `arkcli`（可通过 `ARKCLI_PATH` 指定）。

## 随包二进制

`bin/arkcli.exe` 来自 npm 包 `@volcengine/ark-cli-win32-x64@1.0.64`，遵循 Apache License 2.0；许可证见 `licenses/ARK-CLI-LICENSE.txt`。该二进制仅用于读取本机 Ark CLI 配置下的账户用量信息。

## English summary

A persistent bottom-right HUD for Volcano Ark usage in DeepSeek Harness. It shows this month's token usage, Agent Plan remaining monthly quota, account balance, and free inference quota. Data comes from the bundled Ark CLI and the local `~/.arkcli` profile; the Host exposes only a local `GET /ark-usage` route and never stores or forwards your API key.
