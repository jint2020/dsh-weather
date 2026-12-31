<p align="center">
  <img src="docs/assets/en/banner.png" alt="dsh-weather — Good weather, at a glance" width="100%">
</p>

# dsh-weather

<p align="center">
  <a href="https://github.com/jint2020/dsh-weather/releases"><img alt="GitHub Release" src="https://img.shields.io/github/v/release/jint2020/dsh-weather?style=flat-square&color=4C8FEC&label=release"></a>
  <img alt="DSH >=0.3.0-rc.1 <0.4.0" src="https://img.shields.io/badge/DSH-%3E%3D0.3.0--rc.1%20%3C0.4.0-4C8FEC?style=flat-square">
  <img alt="Providers: Seniverse, Amap, OpenWeather" src="https://img.shields.io/badge/providers-Seniverse%20%C2%B7%20Amap%20%C2%B7%20OpenWeather-4C8FEC?style=flat-square">
  <img alt="Zero npm dependencies" src="https://img.shields.io/badge/npm%20dependencies-0-2EA44F?style=flat-square">
</p>

<p align="center"><a href="README.md">简体中文</a> ｜ <strong>English</strong></p>

Weather where you already look: a live card docked at the bottom of the **DeepSeek Harness** sidebar, and a full dashboard one click away. Pick **Seniverse, Amap, or OpenWeather** as the data source. The plugin has zero npm dependencies and works right after install.

<p align="center"><img src="docs/assets/en/dashboard-light.png" alt="dsh-weather dashboard (light): current conditions, hourly forecast, daily forecast and details" width="78%"></p>
<p align="center"><sub>The dashboard: current conditions · hourly forecast · daily forecast · details</sub></p>

## Why install it

- **Weather at a glance** — the blue gradient card at the bottom of the sidebar shows the city, temperature, condition, today's high / low and the next few hours. It is a button, not a static widget: click it and the dashboard pops out from the card.
- **The details are all there when you want them** — the dashboard has current conditions with a one-line summary, a horizontally scrollable hourly forecast, a daily forecast with temperature range bars, and detail tiles for feels-like, humidity, wind direction / force, etc. The same dashboard also opens as a main panel from the "Weather dashboard" item in the sidebar navigation.
- **Compact when you need it** — the button in the card's top-right corner shrinks the sidebar card to an **84 px compact view** (city, temperature, condition, today's high / low); click it again to restore the configured width and height. The compact choice is remembered. Card appearance can be **light / dark / follow system**; width (120–400 px) and height (80–420 px) are configurable. The card is a container query: type scales with the card and the hourly strip adapts to both dimensions. Dashboard and settings reflow with the window width.
- **Several cities at hand** — configure cities separated by commas (e.g. `Hangzhou,Shanghai,Beijing`); the first is the default and the rest become city tabs at the top of the dashboard. Switch °C / °F and refresh manually.
- **Three providers, one data shape** — the UI, HTTP endpoints and the model tool all receive the same normalized data, so switching providers never changes how you use it.
- **Your agent can check the weather too** — a `weather_now` model tool shares the configuration, adapter layer and key rules with the UI.
- **Keys stay out of the repository** — API keys saved in settings are write-only: the UI only reports "set / not set" and never echoes them. Neither the repository nor the release package contains any real key.

## Screenshots

| Sidebar card · light | Sidebar card · dark |
| :---: | :---: |
| ![Sidebar weather card (light)](docs/assets/en/sidebar-light.png) | ![Sidebar weather card (dark)](docs/assets/en/sidebar-dark.png) |

<details>
<summary><strong>More: dark dashboard and weather settings</strong></summary>
<br>

![Dark weather dashboard](docs/assets/en/dashboard-dark.png)

![Weather settings page](docs/assets/en/settings.png)

</details>

> Screenshots are rendered from the plugin's real `client.js` components with React, using OpenWeather sample data captured on 2026-12-15 (see [scripts/showcase/build.mjs](scripts/showcase/build.mjs)). Dates and times are pinned for a tidy layout demo; nothing here is a live binding or a key.
## Installation

**Requirements**: DSH `>=0.3.0-rc.1 <0.4.0` with the Web UI. The plugin itself has no npm dependencies — **you do not need to run `npm install` / `pnpm install` first**.

1. In DSH, open **Plugins → Add plugin**.
2. Paste the repository URL `https://github.com/jint2020/dsh-weather`, or unpack `jint2020-dsh-weather-<version>.tgz` from [Releases](https://github.com/jint2020/dsh-weather/releases) into a local folder and install from that folder instead.
3. After install, a weather card appears at the bottom of the sidebar, "Weather dashboard" appears in the sidebar navigation, and "Weather" appears in Settings.
4. Open **Settings → Weather**, choose a provider, enter your cities and API key, then save — changes take effect immediately, no restart needed.

```
You bring:   DSH >= 0.3.0-rc.1   +   an API key from a weather provider
You don't:   npm install / a build step / your own backend
```

## Configure it

Everything can be configured in **Settings → Weather**; the dashboard also has a shortcut to it in its top-right corner.

### Providers and keys

| Provider | `provider` | Required | Conditionally required | Data notes |
| --- | --- | --- | --- | --- |
| Seniverse (心知天气) | `seniverse` | Public key `seniversePublicKey` | Private key `seniversePrivateKey` when using the v4 API | v3 uses the public key (private key optional); v4 requires the private key and currently only guarantees coordinate locations (e.g. `30.27:120.15`). Free accounts do not include hourly data. |
| Amap (高德) | `amap` | Web service key `amapKey` | Private key `amapPrivateKey` after enabling "Digital signature" in the Amap console, plus the matching checkbox in settings | City names are first geocoded to an adcode. If signature verification was enabled but the checkbox was not, an `INVALID_USER_SIGNATURE` response triggers one automatic retry with the private key. |
| OpenWeather | `openweather` | API key `openweatherKey` | — | Uses Current Weather + 5 day / 3 hour Forecast; the hourly list takes the next 8 slots and the 5-day list is aggregated from 3-hourly data. |

Key validation runs live on the Save button in **Settings → Weather**: you cannot save while required fields are missing. Neither the repository nor the release package contains any real API key.

### Settings reference

| Field | Description | Default |
| --- | --- | --- |
| `provider` | Weather provider: `seniverse` / `amap` / `openweather` | `seniverse` |
| `location` | City list, separated by commas (ASCII or Chinese comma); **the first is the default city** and becomes the dashboard's first city tab | `杭州` |
| `refreshMinutes` | Card auto-refresh interval, 1–180 minutes | `15` |
| `appearance` | Sidebar card appearance: `light` / `dark` / `auto` (follow system) | `auto` |
| `cardWidth` | Card width in px (120–400); affects the sidebar card only | `216` |
| `cardHeight` | Card height in px (80–420); affects the sidebar card only | `184` |
| `seniverseApiVersion` | Seniverse API version: `v3` / `v4` | `v3` |
| `amapSignatureEnabled` | Whether "Digital signature" is enabled in the Amap console | `false` |

Every field is `volatile()`: saved values apply immediately with no restart. Secret fields carry `role('secret')`, so the UI never echoes a stored key. Leaving a secret input blank keeps the stored value; only "Clear" removes it.

## For your agent: `weather_now`

The Host half registers a `weather_now` model tool. It queries the weather with the current configuration, accepts an optional `refresh: true` to skip the cache, and returns the same data shape as the UI and HTTP endpoints:

```json
{
  "ok": true,
  "weather": {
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
}
```

On failure the tool returns `{ ok: false, error: { provider, message } }` instead. Missing fields are `undefined` (for example, Seniverse free accounts have no hourly data, and Amap provides neither hourly nor feels-like data); the UI hides the corresponding hourly strip or detail tile rather than showing a placeholder.

<details>
<summary>HTTP endpoints and caching</summary>

- `GET /dsh-weather/api/status` — a snapshot of the current settings (**no key values**, only whether each key is set) plus validation results.
- `GET /dsh-weather/api/weather` — weather in the normalized shape; `?location=Shanghai` queries another city without changing the saved default, and `?refresh=1` bypasses the cache.
- The Host keeps an in-memory cache keyed by `provider + city + keys + version/signature flags`, with a TTL of `refreshMinutes`. Concurrent requests for the same key share one upstream call.
- Adapter failures become a `WeatherAdapterError`; the UI and the tool both return structured errors.

</details>

## Keys and security

There are two key sources, in priority order:

1. **Values saved in "Settings → Weather"** — written to the DSH profile configuration and used first.
2. **Launch-time environment variables (optional fallback)** — read as defaults when the matching setting has not been saved:

   `DSH_WEATHER_SENIVERSE_PUBLIC_KEY`, `DSH_WEATHER_SENIVERSE_PRIVATE_KEY`, `DSH_WEATHER_AMAP_KEY`, `DSH_WEATHER_AMAP_PRIVATE_KEY`, `DSH_WEATHER_OPENWEATHER_KEY` (listed in [.env.example](.env.example); the plugin does not load `.env` files itself, so set them in the environment of the DSH process).

`.gitignore` excludes `keys` and `.env*` (keeping `.env.example`). Never commit real keys — once pushed, they stay in git history forever.
## Development and releases

The plugin has no external npm dependencies at runtime and needs no `npm install`. The Host half only uses `@deepseek-ai/schemastery`, which ships with DSH and is resolved from the running environment by [lib/runtime.js](lib/runtime.js). Tests use Node.js ≥ 20's built-in `node:test`.

```sh
pnpm run verify        # syntax checks + offline unit tests (adapters, key rules, component & style rendering)
pnpm run pack:dist     # build dist/jint2020-dsh-weather-<version>.tgz and MANIFEST.txt
pnpm run showcase      # regenerate the README artwork under docs/assets (needs local Chrome/Chromium)
```

- `showcase` screenshots the real `client.js` components through React 18. On first run it downloads the React UMD builds into the system temp directory. Set `CHROME=/path/to/chrome` to pick a browser, and `CHROME_NO_SANDBOX=1` in containers / sandboxed shells where Chrome cannot start its own sandbox.
- Release: bump the version in [package.json](package.json) and push a `v*` tag — the [Release workflow](.github/workflows/release.yml) automatically runs `pnpm run verify`, builds the tarball with `pnpm run pack:dist`, and publishes the GitHub Release with assets:

```sh
git tag v0.4.1 && git push origin v0.4.1
```

The release tarball contains runtime files such as `index.js`, `client.js`, `lib/`, `locale/`, `docs/DETAIL.md` and `icon.svg`; the README artwork is not shipped inside the install package.

## Repository layout

```
dsh-weather/
├── index.js                 # Host half: Config, /dsh-weather/api routes, weather_now tool
├── client.js                # Client half: sidebar preview card, dashboard, settings page (slot registrations)
├── cordis.patch.yml         # Loader patch: insert the Host row dsh-weather
├── lib/
│   ├── providers.js         # Provider catalog + key requirement rules
│   ├── presets.js           # Optional environment-variable key fallback
│   ├── weather-service.js   # Settings validation → cache → adapter layer
│   ├── runtime.js           # Resolve DSH-bundled packages from the running install
│   └── adapters/            # Adapter layer: dispatch providers, return the normalized shape
│       ├── seniverse.js     # Seniverse v3 / v4
│       ├── amap.js          # Amap: geocoding + live / daily forecast + digital signature
│       ├── openweather.js   # OpenWeather: Geocoding + Current + Forecast
│       └── util.js          # Shared requests / WeatherAdapterError
├── locale/{zh,en}.json      # Title and description shown in the plugin manager
├── docs/
│   ├── DETAIL.md            # Plugin detail document (settings and notes)
│   └── assets/              # README artwork: Chinese in the root, English under en/
├── scripts/
│   ├── pack.mjs             # Release packer
│   └── showcase/            # README artwork builder + OpenWeather sample fixtures
├── test/                    # node:test unit tests: adapters, key rules, rendering
├── icon.svg                 # Plugin icon
├── .env.example             # Environment variable key list (example only, no real values)
└── README.en.md             # This English README
```

See [docs/DETAIL.md](docs/DETAIL.md) for the detailed settings and each provider's API limits (in Chinese).

## Known limitations

- **Hourly density depends on the provider**: OpenWeather's free forecast is 3-hourly; Seniverse free accounts and Amap provide no hourly data. In that case the dashboard says "This provider does not provide hourly data" and the sidebar card hides its hourly strip.
- **Seniverse v4** currently only guarantees coordinate locations; use `lat:lon` (e.g. `30.27:120.15`) instead of a city name.
- **The hourly strip is hidden on very short cards** (≤ 132 px), which is intended container-query behavior; at very narrow widths the strip goes from 5 columns to 3 / 2 columns.
- Only the three providers above are supported.

## Data and disclaimer

Weather data comes from the third-party provider you choose ([Seniverse](https://www.seniverse.com/), [Amap](https://lbs.amap.com/), [OpenWeather](https://openweathermap.org/)); please follow their terms of service and usage quotas. This project is not affiliated with or endorsed by those providers. `dsh-weather` is an independently developed community plugin for DeepSeek Harness.
