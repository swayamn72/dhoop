# Reading the map

The IIT Delhi campus pilot uses a frozen [OpenStreetMap extract](https://api.openstreetmap.org/api/0.6/map.json?bbox=77.1895,28.5425,77.1957,28.5487), retrieved on 18 December 2026. The app makes no map tile requests and requires no location permission. It is independent of IIT Delhi.

## Source and rights

Map data © OpenStreetMap contributors. The source and [adapted database](../src/campus.json) are available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). See [OSM copyright](https://www.openstreetmap.org/copyright). The MIT code licence does not replace these terms. The adapted database is the file to reuse for this exact demo. A new extract may change the results.

The extractor keeps geometry and selected place, building and road tags. Raw map editor metadata is excluded. To make a new snapshot, download the linked JSON map extract as a local file and run `node scripts/extract.mjs path/to/map.json`. Check that all five points still lie outdoors and bump the key version in the API and inspector before reusing a cache.

## Model

- The coordinate origin is 28.5456° N, 77.1926° E. For this small area longitude changes by 97,860 metres per degree and latitude by 110,830. East is positive x and south is positive z. A local tangent-plane approximation ignores terrain and curvature.
- The snapshot contains 59 building outlines. Mapped storeys are multiplied by 3.6 m. Missing values default to three storeys, with explicit estimates for the central complex, lecture hall and kiosks in [site.ts](../src/site.ts). Overlapping outlines are tested separately.
- Mapped rows have trees spaced approximately 9 m apart. A seeded layout adds approximate trees in open areas. Canopies are opaque ellipsoids. The same layout feeds the renderer and the ray tests. Trees, road widths, spot names, illustrations and available seating have not been field checked.
- SunCalc supplies an apparent direction using the centre of the sun at each IST minute. The day begins at the first sample above the geometric horizon and stops when the centre drops below it. This excludes atmospheric refraction and can differ from published sunrise and sunset. Sunny intervals include their start and exclude their end.
- A ray starts 0.65 m above the point. A roof, wall or tree intersecting the ray blocks the sun. The first blocker explains a shaded spot. The drawing shows ground shadows cast onto the same horizontal plane. Walls and roofs are stylized. The exact point test takes priority at a silhouette edge.
- Nearby search tries points at 2 m spacing up to 36 m away in order of straight-line distance. It skips footprints, a small clearance around walls, mapped wider roads and trunk centres. For each candidate, a failed final-minute test rejects it early. A successful result must pass every one-minute sample. Suggested points can be inaccessible. The nearby distance is straight-line and seats cannot be reserved.
- Buildings outside the extract, fog, haze, clouds, awnings, parked vehicles, slopes and unmapped changes can all affect the result. Uncertainty is highest close to obstacles and at low sun angles. Distances and minute counts are model estimates.

## Walking routes

[Sun walks](../src/walk.ts) connects six stops using 16 selected paths and service roads in the frozen extract. Edges are bidirectional and join at shared coordinates. The graph excludes segments that sample inside buildings at one-metre intervals. Road indices and stop coordinates depend on this snapshot. Recheck them when updating the map. We have no live information about gates, accessibility, construction or permission to use a particular path.

Dijkstra's algorithm gives the shortest remaining distance from each vertex. A depth-first search enumerates loop-free paths, skipping branches that would exceed 135% of the shortest distance. Splitting each edge into sections no longer than 4 m lets us check the midpoint at its expected arrival minute, assuming 1.25 m/s and no stops. The same 65 cm ray test is used throughout. We rank by the share of time in direct sun and prefer the shorter path on ties.

At 2:15 PM IST on 18 December 2026, 22 paths qualify from Library west to Central Avenue. The shortest takes about 195 seconds with 128 in sun. The sunniest takes 209 seconds with 181 in sun. These estimates depend on the time, tree layout and building heights. Run `npm run verify` after building with DynamoDB Local running to reproduce this comparison.

## Weather

The API requests seven days of [Open-Meteo hourly forecasts](https://open-meteo.com/en/docs) at the campus origin in India Standard Time. Weather data by Open-Meteo is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We average cloud cover by overlap with the selected interval, take minimum visibility, and apportion sunshine seconds by time. Sunshine duration covers the preceding hour, so the 3 PM value describes 2–3 PM. Walk durations are rounded up to whole minutes for the weather summary.

The app flags fog for code 45 or 48 or visibility under 1 km. At least 80% cloud or under 10% sunshine triggers a limited-sun warning. These are app heuristics. A forecast is for the area and cannot pinpoint a passing cloud. It supplies context for the clear-sky geometry. It does not move shadows. If a required hour is missing, the selected date is outside the forecast or the response is over an hour old, the app shows **Model only**.

## Checking the model against photos

We treated the photos' capture times as local time. Camera positions and the exact ground points pictured are unknown. The [reproducible tests](../tests/observations.test.ts) check the model's output at those times. The photos support qualitative comparisons only.

| Reference | Model prediction | What the photo tells us |
| --- | --- | --- |
| [Bio-Tech Lawns, Anshultanwar1](https://commons.wikimedia.org/wiki/File:Iitd_main_building_view.jpg) · 13 Jan 2026, 8:05 AM | The sun is about 9° above the horizon in the southeast. A modelled canopy shades the lawn pin. | The upper façade catches light and the grass looks muted. Haze and the low sun make the precise shadow hard to judge. |
| [Central Library, Mahi zahidi](https://commons.wikimedia.org/wiki/File:Central_library_of_IIT_Delhi.jpg) · 10 Feb 2026, 2:21 PM | The library blocks the sun at local coordinates `[-93,105]`. Ten metres east, `[-83,105]` receives sun. | The image shows mixed light and a raised walkway missing from the map. Expect errors around that edge. |

For an on-site check, stand at the selected point in clear weather, choose **Check a shadow on campus** and record what you see. Dhoop compares your report with the prediction at the current IST minute regardless of slider position. Reports are self-reported, limited to one per point per day, and kept in browser storage for up to 100 checks. The agreement count describes those reports only. No on-site accuracy rate has been established.

## Shared data

A saved spot contains an IST date, minute, duration, and either a named spot or a local pin coordinate. The API generates a random link ID. Anyone with that link can read the plan for seven days. The API checks expiry on read. DynamoDB TTL handles eventual cleanup in AWS. Local files live in `.cache/dynamodb` and may retain expired records.

Walk links put the stop IDs, date, departure minute and selected option directly in the URL. They have no seven-day expiry. The API caches results by the route parameters. Weather requests use the fixed campus origin. The app does not collect a user identity. Opening the optional Google Maps link sends the selected coordinates to Google.
