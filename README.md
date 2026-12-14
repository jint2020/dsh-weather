# @jint2020/dsh-weather

DSH 天气插件：抽象多家天气 API 的适配层（心知天气 / 高德 / OpenWeather），按用户选择调用对应服务商并返回统一数据结构；提供配置页、左下角天气预览与天气看板。

- 卡片外观支持**白天 / 夜间 / 跟随系统**，并可在配置页自定义卡片**宽高**。
- **响应式**：卡片用容器查询随自身尺寸缩放字号与信息密度；看板、配置页随窗口宽度重排。
- 城市用逗号分隔配置（如 `杭州,上海,北京`），第一个为默认城市，同时同步为看板左上角的城市标签。

## 文件结构

```
dsh-weather/
├── package.json          # bundle 清单：exports、engines.dsh、dsh.bundle.patch、dsh.client
├── cordis.patch.yml      # Loader 补丁：插入 Host 行 `dsh-weather`
├── index.js              # Host 半：Config、/dsh-weather/api 路由、weather_now 工具
├── client.js             # Client 半：天气预览、天气看板、天气配置页（slot 注册）
├── lib/
│   ├── presets.js        # 预置 API Key（来自 keys 文件，仅作默认值）
│   ├── providers.js      # 服务商目录 + 密钥必填规则
│   ├── weather-service.js# 配置读取 → 校验 → 适配层 → 缓存
│   └── adapters/
│       ├── index.js      # 适配层入口：分派服务商，返回统一结构
│       ├── seniverse.js  # 心知天气 v3 / v4
│       ├── amap.js       # 高德（地理编码 + 天气 + 数字签名）
│       ├── openweather.js# OpenWeather（Geocoding + Current + Forecast）
│       └── util.js       # 公共请求 / 错误类型
├── locale/{zh,en}.json   # 插件管理器显示的标题与描述
├── icon.svg
├── docs/DETAIL.md        # 插件详情页
├── .npmrc / pnpm-lock.yaml / node_modules  # 运行时依赖（schemastery、dsh-tools）
└── keys                  # 预置密钥来源（只读，不被插件加载）
```

## 密钥与安全

仓库与发布包中**不含任何真实 API Key**。密钥有两个来源，按优先级：

1. 「设置 → 天气配置」中保存的值（写入 DSH 配置，优先）；
2. 启动环境变量（可选兜底）：`DSH_WEATHER_SENIVERSE_PUBLIC_KEY`、`DSH_WEATHER_SENIVERSE_PRIVATE_KEY`、`DSH_WEATHER_AMAP_KEY`、`DSH_WEATHER_AMAP_PRIVATE_KEY`、`DSH_WEATHER_OPENWEATHER_KEY`。参见 `.env.example`。

`.gitignore` 已排除 `keys`、`.env*`（保留 `.env.example`）。请不要把真实密钥提交进仓库——一旦推送，它会永久留在 git 历史里。

## 开发与发布

```sh
npm run verify      # 语法检查 + 适配层/密钥规则单测（离线，mock fetch）
npm run pack:dist   # 生成 dist/local-dsh-weather-<version>.tgz
```

插件**没有任何 npm 依赖**，不需要 `npm install` / `pnpm install`。Host 半只用到随 DSH 一起安装的 `@deepseek-ai/schemastery`，由 `lib/runtime.js` 从运行环境解析（见下）。

发布：推送 `v*` 标签后，用下面的命令打包并手动挂到 GitHub Release（本仓库未使用 CI）：

```sh
pnpm run pack:dist
gh release create v0.1.0 dist/*.tgz dist/MANIFEST.txt --generate-notes
```

## 统一数据结构

`fetchWeather(settings)` 与 `/dsh-weather/api/weather`、`weather_now` 工具返回同一结构：

```json
{
  "provider": "seniverse | amap | openweather",
  "locationName": "杭州",
  "observedAt": "2026-12-14T10:00:00+08:00",
  "fetchedAt": "2026-12-14T10:46:17.000Z",
  "current": { "temperature": 14, "feelsLike": 13, "text": "多云", "code": "4",
               "humidity": 76, "windDirection": "西北", "windScale": 2, "windSpeed": 8.05 },
  "hourly": [{ "time": "11:00", "temperature": 15, "text": "多云", "code": "4" }],
  "daily":  [{ "date": "2026-12-14", "textDay": "多云", "textNight": "晴", "high": 17, "low": 9 }],
  "attribution": "数据来源：心知天气"
}
```

缺失的字段为 `undefined`（例如心知免费账号没有湿度 / 风力，高德没有逐小时数据）。

## 接入运行

1. 在 DSH 中打开 **插件 → 添加插件**，粘贴仓库地址 `https://github.com/jint2020/dsh-weather`，或选择本地目录安装——**不需要先执行 `npm install`**。
2. 安装后左侧栏底部出现天气预览卡片；左侧导航出现「天气看板」；设置中出现「天气配置」。
3. 在「设置 → 天气配置」选择服务商、填写城市与 API Key，点击保存（密钥立即生效，无需重启）。

密钥规则：

- 心知天气：公钥必填；私钥非必填，仅当使用 v4 接口时必填。
- 高德：Key 必填；数字签名私钥仅当在高德开发者控制台开启「数字签名」后必填。
- OpenWeather：Key 必填。

## 验证

```sh
node --check index.js && node --check client.js
```

适配层与密钥规则可脱离 DSH 用 mock `fetch` 测试（见仓库根目录之外的临时测试或自行编写）。
