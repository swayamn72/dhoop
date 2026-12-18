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
- Nearby search tries points at 2 m spacing up to 36 m away in order of straight-line distance. It skips footprints, a small clearance around walls, mapped wider roads and trunk centres. For each candidate, a failed final-minute test rejects it early. A successful result must pass every one-minute sample. Suggested points can be inaccessible. No routing or seat reservation is implied.
- Buildings outside the extract, fog, haze, clouds, awnings, parked vehicles, slopes and unmapped changes can all affect the result. Uncertainty is highest close to obstacles and at low sun angles. Distances and minute counts are model estimates.

## Shared data

A share request contains only an IST date, minute, duration, and either a named spot or a local pin coordinate. The API generates an unguessable link ID. Anyone with that link can read the plan for seven days. The API checks expiry on read. DynamoDB TTL handles eventual cleanup in AWS. Local files live in `.cache/dynamodb` and may retain expired records. The app does not collect a user identity. Opening the optional Google Maps link sends the selected coordinates to Google.
