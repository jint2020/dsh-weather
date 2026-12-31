# Weather (@jint2020/dsh-weather)

Displays a live weather card at the bottom of the DSH sidebar and opens the **Weather dashboard** on click. Choose a provider and configure your API key in **Settings → Weather**.

## Features

- **Sidebar weather preview**: Blue gradient card showing the default city, current temperature, condition, today's high/low, and the next 5 hours. Click to pop open the Weather dashboard anchored at the card (dismiss with Esc or by clicking the backdrop).
- **Compact toggle**: The top-right button shrinks the sidebar card to an 84 px compact view (city, temperature, condition, today's high/low) and restores the configured height on a second click. The compact preference is saved in browser storage.
- **Appearance & sizing**: Supports light, dark, and follow-system modes, plus custom width (120–400 px) and height (80–420 px) for the sidebar card. Container queries adapt typography and hourly columns automatically.
- **Multiple cities**: Configure comma-separated cities; the first city stays pinned to the sidebar preview card, and all cities appear as independent tabs at the top of the dashboard with per-city caching.
- **Weather dashboard**: City tabs, persisted °C / °F toggle (wind speed switches between km/h and mph), shortcut to Weather settings, current conditions with a one-line summary, scrollable hourly forecast, multi-day forecast with temperature range bars, detail tiles (feels like, wind direction/force, humidity, wind speed, provider, updated time), and manual refresh. Also available as a main panel via **Weather dashboard** in the sidebar navigation.
- **Weather settings**: Supports **Seniverse**, **Amap**, and **OpenWeather**; configure cities and provider API keys.
- **Model tool `weather_now`**: Queries the configured weather using the same adapter layer and key rules as the UI.

## Settings

| Field | Description | Requirement |
|---|---|---|
| `provider` | Provider: `seniverse` / `amap` / `openweather` | Default `seniverse` |
| `location` | Comma-separated cities; **the first is the default city** (e.g. `Hangzhou,Shanghai,Beijing`) | Default `杭州` |
| `refreshMinutes` | Auto-refresh interval and cache TTL (1–180 minutes) | Default `15` |
| `appearance` | Sidebar card appearance: `auto` (follow system) / `light` / `dark` | Default `auto` |
| `cardWidth` | Sidebar card width in px (120–400) | Default `216` |
| `cardHeight` | Sidebar card height in px (80–420) | Default `184` |
| `seniversePublicKey` | Seniverse public key | **Required** for Seniverse |
| `seniversePrivateKey` | Seniverse private key | **Optional**; required for `v4` |
| `seniverseApiVersion` | Seniverse API version (`v3` / `v4`) | Default `v3` |
| `amapKey` | Amap web service key | **Required** for Amap |
| `amapPrivateKey` | Amap digital signature private key | **Optional**; required when signature is enabled in Amap console |
| `amapSignatureEnabled` | Whether digital signature is enabled in Amap console | Default `false` |
| `openweatherKey` | OpenWeather API key | **Required** for OpenWeather |

All fields are `volatile()`: saved changes apply immediately without restarting DSH. Secret fields use `role('secret')` — the UI only shows "set / not set" and never echoes stored keys.

## Notes & limitations

- **Seniverse**: v3 authenticates via `key=` (uses private key if set, otherwise falls back to public key); v4 requires the private key and currently only guarantees coordinate locations (`lat:lon`, e.g. `30.27:120.15`). Free accounts do not include hourly data.
- **Amap**: City names are geocoded to an adcode. When "Digital signature" is enabled in settings, requests are signed immediately; if enabled in the Amap console while unchecked in settings, `INVALID_USER_SIGNATURE` triggers one automatic signed retry when a private key is stored. Amap's upstream API returns Chinese condition/wind labels, which are mapped to English via a lightweight built-in dictionary in English UI mode.
- **OpenWeather**: Uses the free Current Weather and 5 day / 3 hour Forecast APIs; daily forecasts are aggregated from 3-hourly slots and wind speed is normalized from m/s to km/h.
- **Caching & refresh**: The sidebar card refreshes automatically every `refreshMinutes`. Opening the dashboard or switching city tabs uses the server's per-city cache while valid; click **Refresh** to bypass the cache and fetch fresh data.
