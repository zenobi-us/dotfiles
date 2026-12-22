---
fetched_at: 2026-12-22T11:16:08Z
id: bom-homeassistant-api-research
linked_from: []
schemaVersion: shared-context-source/v1
source: bom-homeassistant-api
title: BOM API usage and Home Assistant integration
type: Concept
url: https://github.com/bremor/bureau_of_meteorology
---

# BOM API usage and Home Assistant integration

Purpose: Explain the BOM access failure and the supported integration upgrade path.
Reader: Home Assistant owner who plans conditional garden watering.
Research date: 2026-12-22.

## Overview

The installed integration reports v2.3.0 and explicitly requests a Home Assistant restart. The supplied errors use the legacy API. Upstream v2.0.0 migrated to the new API after the legacy service stopped working. A pending restart is the strongest explanation for the mismatch. This remains an inference until the running integration loads the new code and returns current data. No restart or watering change occurred during this research.

## Distinguish official data access from the custom integration

BOM documents free forecast, warning and observation products through its web and anonymous FTP services. Registered services offer support and continuity. Some free products exclude commercial use. The official data-services pages reviewed do not document the website JSON interface as a supported public developer API. Endpoint details below describe the custom integration, not an official BOM service contract. [BOM data services](https://www.bom.gov.au/resources/data-services) and [automated weather feeds](https://www.bom.gov.au/catalogue/data-feeds.shtml).

The legacy integration requests `https://api.weather.bom.gov.au/v1/locations/{geohash}/...`. Upstream issue 385 records widespread HTTP 403 failures from 9 December. This date matches the supplied logs and retained local data. The upstream v2.0.0 release on 14 December explicitly states that it moves to the new APIs because the legacy APIs stopped working. These sources establish the migration, not the specific BOM access-control policy. [Issue 385](https://github.com/bremor/bureau_of_meteorology/issues/385) and [v2.0.0 release](https://github.com/bremor/bureau_of_meteorology/releases/tag/v2.0.0).

The v2.3.0 client uses `https://api.bom.gov.au/apikey/v1`. It resolves places and nearby observation stations. Forecasts use grid coordinates and a timezone. Observations use a station identifier. This is not a hostname-only replacement for geohash URLs. [Versioned client source](https://github.com/bremor/bureau_of_meteorology/blob/v2.3.0/custom_components/bureau_of_meteorology/PyBoM/api_client.py#L20-L29).

The client includes these resource paths:

- Place search: `/locations/places/autocomplete`, `/locations/places/search` and `/locations/places/details/place/{place_id}`.
- Forecasts: `/forecasts/daily/{x}/{y}`, `/forecasts/1hourly/{x}/{y}` and `/forecasts/3hourly/{x}/{y}`, with the `timezone` parameter.
- Observations: `/observations/latest/{station_id}/atm/surf_air`.

These paths come from the versioned client. Do not patch only the old hostname or copy request headers as an access workaround. Use the released integration and its location configuration. Direct BOM API requests were not made during this research. [Client methods](https://github.com/bremor/bureau_of_meteorology/blob/v2.3.0/custom_components/bureau_of_meteorology/PyBoM/api_client.py).

## Correlate the deployed installation

A read-only `hass_local` query returned these attributes for `update.bureau_of_meteorology_update`:

- Installed version: `v2.3.0`.
- Latest version: `v2.3.0`.
- Release summary: `Restart of Home Assistant required`.

Previous live queries returned observations dated 9 December and forecasts for 9–16 December. The supplied log requests `api.weather.bom.gov.au`, which does not match the v2.3.0 client base. Installed-version metadata does not prove which Python code the running process loaded.

Upstream v2.2.0 also fixed manual weather updates so they refresh the coordinator. Repeated refresh commands cannot replace a required restart after code installation. [v2.2.0 release](https://github.com/bremor/bureau_of_meteorology/releases/tag/v2.2.0) and [v2.3.0 weather update method](https://github.com/bremor/bureau_of_meteorology/blob/v2.3.0/custom_components/bureau_of_meteorology/weather.py#L272-L273).

## Interpret rainfall fields correctly

BOM explains that the lower range amount has a 75% chance of exceedance. The upper amount has a 25% chance of exceedance. These are not absolute minimum and maximum amounts. Zero is a special case. Forecasts describe an area, while observations measure conditions at a station. [Official rain interpretation](https://www.bom.gov.au/resources/learn-and-explore/forecasting-knowledge-centre/rain-forecasting).

The v2.3.0 adapter maps `exceeding_75percentchance_total_mm` to the lower amount and `exceeding_25percentchance_total_mm` to the upper amount. It uses the 50% amount only if both are absent. It rounds the amounts. The daily probability comes from `any_probability_percent`. [Rain adapter source](https://github.com/bremor/bureau_of_meteorology/blob/v2.3.0/custom_components/bureau_of_meteorology/PyBoM/api_client.py).

Crucially, the Home Assistant daily forecast field `precipitation` uses `rain_amount_max`. It represents the upper range amount, not mean expected rainfall. The forecast field `precipitation_probability` uses `rain_chance`. Sensor entities preserve the separate lower and upper amounts. A watering decision must not treat the upper amount as guaranteed rain or multiply it by probability as an expected-value formula. [Weather forecast mapping](https://github.com/bremor/bureau_of_meteorology/blob/v2.3.0/custom_components/bureau_of_meteorology/weather.py#L87-L104).

## Restore service before enabling watering decisions

1. Create a full Home Assistant backup before the v1-to-v2 configuration migration.
2. Restart Home Assistant to load the installed integration code. A restart interrupts Home Assistant services.
3. Keep the existing integration entry. Open Configure and review the forecast place, observation station and sensor choices.
4. Query the observations and daily forecast again. Check the observation time, issue time and local forecast dates.
5. If errors remain, inspect only new log entries after the restart. Distinguish legacy-host errors from new-host errors.

The upstream migration is forward-only. Restoring v1 requires a pre-upgrade full backup, not replacement of integration files alone. [Upstream upgrade guidance](https://github.com/bremor/bureau_of_meteorology#upgrading-from-v1-to-v2).

For watering, retain the requested 24°C starting threshold. Select the forecast by Adelaide local date and reject missing or stale data. Rain thresholds remain provisional. Fresh probability and range data are prerequisites for choosing the final rule. Station rainfall does not prove rainfall at the backyard.
