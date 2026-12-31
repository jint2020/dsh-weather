<p align="center">
  <img src="docs/assets/banner.png" alt="dsh-weather — 抬眼，就是好天气" width="100%">
</p>

# dsh-weather

<p align="center">
  <a href="https://github.com/jint2020/dsh-weather/releases"><img alt="GitHub Release" src="https://img.shields.io/github/v/release/jint2020/dsh-weather?style=flat-square&color=4C8FEC&label=release"></a>
  <img alt="DSH >=0.3.0-rc.1 <0.4.0" src="https://img.shields.io/badge/DSH-%3E%3D0.3.0--rc.1%20%3C0.4.0-4C8FEC?style=flat-square">
  <img alt="Providers: Seniverse, Amap, OpenWeather" src="https://img.shields.io/badge/providers-Seniverse%20%C2%B7%20Amap%20%C2%B7%20OpenWeather-4C8FEC?style=flat-square">
  <img alt="Zero npm dependencies" src="https://img.shields.io/badge/npm%20dependencies-0-2EA44F?style=flat-square">
</p>

<p align="center"><strong>简体中文</strong> ｜ <a href="README.en.md">English</a></p>

把天气放在你本来就会看到的地方：一张停在 **DeepSeek Harness** 侧栏底部的实时卡片，和一块点开就能读完的天气看板。数据来自 **心知天气 / 高德 / OpenWeather**，任选一家；插件零 npm 依赖，装上即用。

<p align="center"><img src="docs/assets/dashboard-light.png" alt="dsh-weather 天气看板（浅色）：当前天气、逐小时、未来几天与详细信息" width="78%"></p>
<p align="center"><sub>天气看板：当前天气 · 逐小时预报 · 未来几天 · 详细信息</sub></p>

## 为什么装它

- **抬眼就有天气** —— 左下角蓝色渐变卡片显示城市、气温、天气现象、今日高低温与接下来几个时点的预报；它是按钮而不是一张静态图，点一下就从卡片处弹出看板。
- **想看细节时，信息是齐的** —— 看板里有当前天气与一句话摘要、可横向滚动的逐小时预报、带温差条的多日预报，以及体感、湿度、风向风力等详细信息；也可以从左侧导航「天气看板」以主面板打开。
- **占地小，信息还在** —— 卡片右上角按钮可一键把侧栏卡片缩成 **84 px 高的「城市 + 温度 + 天气 + 今日高低温」紧凑视图**，再点一次恢复配置的默认宽高；紧凑状态会记住。卡片外观可选 **白天 / 夜间 / 跟随系统**；宽度（120–400 px）与高度（80–420 px）可调，靠容器查询（container query）随自身尺寸缩放字号、精简小时条；看板与配置页也会随窗口宽度重排。
- **多城市随手切换** —— 城市用逗号分隔配置（例如 `杭州,上海,北京`），第一个是默认城市，其余成为看板顶部的城市标签；支持 °C / °F 切换与手动刷新。
- **三家服务商，一套数据结构** —— 界面、HTTP 接口和模型工具拿到的是同一份规范化数据，切换服务商不用改用法。
- **Agent 也能查天气** —— 注册了模型工具 `weather_now`，与界面共用配置、适配层和密钥规则。
- **密钥不进仓库** —— 配置页里保存的密钥是只写的：界面只告诉你「已设置 / 未设置」，不回显；仓库与发布包不含任何真实 Key。

## 界面预览

| 侧栏卡片 · 白天 | 侧栏卡片 · 夜间 |
| :---: | :---: |
| ![侧栏天气卡片（白天）](docs/assets/sidebar-light.png) | ![侧栏天气卡片（夜间）](docs/assets/sidebar-dark.png) |

<details>
<summary><strong>展开：深色看板与天气配置页</strong></summary>
<br>

![深色天气看板](docs/assets/dashboard-dark.png)

![天气配置页](docs/assets/settings.png)

</details>

> 配图由插件真实的 `client.js` 组件配合 React 渲染，使用 2026-12-15 采集的 OpenWeather 样例数据（见 [scripts/showcase](scripts/showcase/build.mjs)）；图中的日期与时间为排版演示而固定，不是实时数据。
## 安装

**环境要求**：DSH `>=0.3.0-rc.1 <0.4.0`，使用 Web 界面。插件本身没有 npm 依赖，**不需要先执行 `npm install` / `pnpm install`**。

1. 打开 DSH 的 **插件 → 添加插件**。
2. 粘贴仓库地址 `https://github.com/jint2020/dsh-weather`，或先把 [Releases](https://github.com/jint2020/dsh-weather/releases) 里的 `jint2020-dsh-weather-<版本>.tgz` 解压到本地目录，再选择该目录安装。
3. 安装完成后：左侧栏底部出现天气卡片，左侧导航出现「天气看板」，设置里出现「天气配置」。
4. 打开 **设置 → 天气配置**，选择服务商、填写城市与 API Key，点击保存 —— 保存即生效，无需重启。

```
你只需要：DSH ≥ 0.3.0-rc.1   +   一个天气服务商的 API Key
无需准备：npm install / 构建步骤 / 自建后端
```

## 配置天气

在 **设置 → 天气配置** 里可以完成全部配置；看板右上角也留了「天气配置」的快捷入口。

### 数据服务商与密钥

| 服务商 | `provider` | 必填 | 条件必填 | 数据说明 |
| --- | --- | --- | --- | --- |
| 心知天气 | `seniverse` | 公钥 `seniversePublicKey` | 使用 v4 接口时需私钥 `seniversePrivateKey` | v3 需要公钥、选填私钥；v4 必须私钥，目前只保证经纬度地点（如 `30.27:120.15`）。免费账号不提供逐小时数据。 |
| 高德 | `amap` | Web 服务 Key `amapKey` | 在高德控制台开启「数字签名」后需私钥 `amapPrivateKey`，并在配置页勾选对应选项 | 城市名会先经地理编码换成 adcode。若误开了签名却未勾选，遇到 `INVALID_USER_SIGNATURE` 会自动带私钥重试一次。 |
| OpenWeather | `openweather` | API Key `openweatherKey` | — | 使用 Current Weather + 5 day / 3 hour Forecast；逐小时列表取接下来 8 个时点，逐日预报由 3 小时数据聚合为 5 天。 |

密钥检查在「设置 → 天气配置」的保存按钮上实时进行：缺失必填项时无法保存。仓库和发布包中**不包含任何真实 API Key**。

### 配置项一览

| 配置项 | 说明 | 默认值 |
| --- | --- | --- |
| `provider` | 数据服务商：`seniverse` / `amap` / `openweather` | `seniverse` |
| `location` | 城市列表，中英文逗号均可分隔；**第一个是默认城市**，并同步为看板顶部的城市标签 | `杭州` |
| `refreshMinutes` | 卡片自动刷新间隔，1–180 分钟 | `15` |
| `appearance` | 侧栏卡片外观：`light` 白天 / `dark` 夜间 / `auto` 跟随系统 | `auto` |
| `cardWidth` | 卡片宽度（px，120–400），仅影响侧栏预览卡片 | `216` |
| `cardHeight` | 卡片高度（px，80–420），仅影响侧栏预览卡片 | `184` |
| `seniverseApiVersion` | 心知天气接口版本：`v3` / `v4` | `v3` |
| `amapSignatureEnabled` | 是否已在高德控制台开启数字签名 | `false` |

所有配置项都是 `volatile()`：保存后立即生效，无需重启。密钥字段标记为 `role('secret')`，界面不会回显已保存的值；留空则保持不变，点击「清除」才会删除。

## 给模型用：`weather_now`

Host 半会向模型注册 `weather_now` 工具。它按当前配置查询天气，支持可选参数 `refresh: true` 跳过缓存重新拉取，返回与界面、HTTP 路由同构的数据：

```json
{
  "provider": "openweather",
  "locationName": "深圳市",
  "observedAt": "2026-12-15T06:21:44.000Z",
  "fetchedAt": "2026-12-15T06:21:45.120Z",
  "current": {
    "temperature": 23, "feelsLike": 23.18, "text": "晴，少云", "code": "801",
    "humidity": 70, "windDirection": "东风", "windScale": 1, "windSpeed": 1.34
  },
  "hourly": [{ "time": "17:00", "temperature": 22.27, "text": "晴", "code": "800" }],
  "daily": [{ "date": "2026-12-15", "textDay": "晴", "textNight": "", "high": 22.27, "low": 19.48 }],
  "attribution": "OpenWeather"
}
```

`weather_now` 的外层返回是 `{ ok: true, weather: { ... } }`（失败时为 `{ ok: false, error: { provider, message } }`）；上面的例子展示的是其中的 `weather` 部分。缺失的字段为 `undefined`（例如心知免费账号没有逐小时、高德不提供逐小时与体感温度），界面会隐藏对应的小时条 / 信息卡片，而不是显示占位符。

<details>
<summary>HTTP 接口与缓存策略</summary>

- `GET /dsh-weather/api/status` —— 返回当前配置快照（**不含密钥值**，只有各密钥是否已设置）与校验结果。
- `GET /dsh-weather/api/weather` —— 返回统一结构的天气数据；`?location=上海` 查询其他城市而不改保存的默认城市，`?refresh=1` 强制绕过缓存。
- Host 内存缓存按 `provider + 城市 + 密钥 + 版本/签名开关` 区分，TTL 为 `refreshMinutes`；相同配置的并发请求会合并为一次上游调用。
- 适配层异常会转成 `WeatherAdapterError`，界面和工具都以结构化错误返回。

</details>
## 密钥与安全

密钥有两个来源，按优先级：

1. **「设置 → 天气配置」中保存的值** —— 写入 DSH 的 profile 配置，优先使用。
2. **启动环境变量（可选兜底）** —— 对应配置尚未保存时作为默认值读取：

   `DSH_WEATHER_SENIVERSE_PUBLIC_KEY`、`DSH_WEATHER_SENIVERSE_PRIVATE_KEY`、`DSH_WEATHER_AMAP_KEY`、`DSH_WEATHER_AMAP_PRIVATE_KEY`、`DSH_WEATHER_OPENWEATHER_KEY`（清单见 [.env.example](.env.example)；插件不会自动加载 `.env` 文件，变量应设置在运行 DSH 的进程环境里）。

`.gitignore` 已排除 `keys`、`.env*`（保留 `.env.example`）。请不要把真实密钥提交进仓库 —— 一旦推送，它会永久留在 git 历史里。

## 开发与发布

插件运行时不依赖任何外部 npm 包，不需要 `npm install`。Host 半只用到随 DSH 一起安装的 `@deepseek-ai/schemastery`，由 [lib/runtime.js](lib/runtime.js) 从运行环境解析。开发和测试使用 Node.js ≥ 20 自带的 `node:test`。

```sh
pnpm run verify        # 语法检查 + 离线单测（适配层、密钥规则、组件与样式渲染）
pnpm run pack:dist     # 打包到 dist/jint2020-dsh-weather-<version>.tgz，并生成 MANIFEST.txt
pnpm run showcase      # 重新生成 docs/assets 下的 README 配图（需要本机 Chrome/Chromium）
```

- `showcase` 用真实 `client.js` 组件 + React 18 渲染截图；首次运行会把 React UMD 下载到系统临时目录，可用 `CHROME=/path/to/chrome` 指定浏览器，容器环境可设 `CHROME_NO_SANDBOX=1`。
- 发布：更新 [package.json](package.json) 的版本号并推送 `v*` 标签，[Release 工作流](.github/workflows/release.yml)会自动运行 `pnpm run verify`、`pnpm run pack:dist`，并将打包产物上传到 GitHub Release：

```sh
git tag v0.4.1 && git push origin v0.4.1
```

发布包 `tar.gz` 内包含 `index.js`、`client.js`、`lib/`、`locale/`、`docs/DETAIL.md`、`icon.svg` 等运行时文件；README 的宣传图不会打进安装包。

## 目录结构

```
dsh-weather/
├── index.js                 # Host 半：Config、/dsh-weather/api 路由、weather_now 工具
├── client.js                # Client 半：侧栏预览卡片、天气看板、天气配置页（slot 注册）
├── cordis.patch.yml         # Loader 补丁：插入 Host 行 dsh-weather
├── lib/
│   ├── providers.js         # 服务商目录 + 密钥必填规则
│   ├── presets.js           # 可选的环境变量密钥兜底
│   ├── weather-service.js   # 配置校验 → 缓存 → 适配层
│   ├── runtime.js           # 从运行中的 DSH 解析内置依赖
│   └── adapters/            # 适配层：分派服务商，返回统一结构
│       ├── seniverse.js     # 心知天气 v3 / v4
│       ├── amap.js          # 高德：地理编码 + 实况 / 逐日预报 + 数字签名
│       ├── openweather.js   # OpenWeather：Geocoding + Current + Forecast
│       └── util.js          # 公共请求 / WeatherAdapterError
├── locale/{zh,en}.json      # 插件管理器中显示的标题与描述
├── docs/
│   ├── DETAIL.md            # 插件详情页（配置项与说明）
│   └── assets/              # README 配图：中文在根目录，英文的在 en/ 下
├── scripts/
│   ├── pack.mjs             # 发布打包脚本
│   └── showcase/            # README 配图生成器与 OpenWeather 样例数据
├── test/                    # node:test 单测：适配层、密钥规则、渲染
├── icon.svg                 # 插件图标
├── .env.example             # 环境变量密钥清单（示例，无真实值）
└── README.en.md             # 英文说明
```

更细的配置说明与各家接口限制见 [docs/DETAIL.md](docs/DETAIL.md)。

## 已知限制

- **逐小时数据的密度取决于服务商**：OpenWeather 免费预报是 3 小时步长；心知天气免费账号和高德不提供逐小时，此时看板显示「当前服务商不提供逐小时数据」，侧栏卡片隐藏小时条。
- **心知天气 v4** 目前只保证经纬度地点，请使用 `纬度:经度`（例如 `30.27:120.15`）而不是城市名。
- **卡片高度很矮时会隐藏小时条**（≤ 132 px），这是容器查询的预期行为；宽度很窄时小时条从 5 列变为 3 / 2 列。
- 目前仅支持以上三家服务商。

## 数据来源与声明

天气数据来自你选择的第三方服务商（[心知天气](https://www.seniverse.com/)、[高德开放平台](https://lbs.amap.com/)、[OpenWeather](https://openweathermap.org/)），请遵守各自的服务条款与用量配额。本项目与上述服务商无隶属或背书关系；`dsh-weather` 是独立开发的 DeepSeek Harness 社区插件。
