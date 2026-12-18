import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
const { packages } = JSON.parse(readFileSync('package-lock.json', 'utf8'))
const groups = new Map()
for (const [folder, dep] of Object.entries(packages)) {
  if (!folder || dep.dev) continue
  const name = folder.split('node_modules/').pop()
  const file = readdirSync(folder).find((s) => /^licen[sc]e(\.txt|\.md)?$/i.test(s))
  let license
  if (file)
    license = readFileSync(folder + '/' + file, 'utf8')
      .replaceAll('\r', '')
      .trim()
  else if (dep.license === 'Apache-2.0')
    license = readFileSync('node_modules/@aws-sdk/client-dynamodb/LICENSE', 'utf8')
      .replaceAll('\r', '')
      .trim()
  else if (dep.license === 'MIT-0')
    license =
      'Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.\nMIT No Attribution (MIT-0)\nhttps://spdx.org/licenses/MIT-0.html'
  else throw new Error('Check license for ' + name)
  const list = groups.get(license) ?? []
  list.push(name + ' ' + dep.version + ' (' + (dep.license ?? 'BSD-2-Clause') + ')')
  groups.set(license, list)
}
const intro = `Dhoop • Winter Hacks 2026
Map data © OpenStreetMap contributors, available under the Open Database License (ODbL) 1.0.
https://www.openstreetmap.org/copyright
https://opendatacommons.org/licenses/odbl/1-0/
Download the adapted database at https://github.com/swayamn72/dhoop/blob/main/src/campus.json
See docs/DATA.md for the projection, adjustments and limitations.

Weather data by Open-Meteo, https://open-meteo.com/, CC BY 4.0
https://creativecommons.org/licenses/by/4.0/
The app aggregates hourly cloud, visibility and sunshine estimates for each time window.
Photographic references for the field comparison (linked, not redistributed)
Anshultanwar1, https://commons.wikimedia.org/wiki/File:Iitd_main_building_view.jpg
Mahi zahidi, https://commons.wikimedia.org/wiki/File:Central_library_of_IIT_Delhi.jpg

Original code and illustrated scenes by the Dhoop project, with Codex and Claude Code assistance.
The map and third-party dependencies keep their own licences. DynamoDB Local is downloaded
separately from AWS for local development and is subject to the DynamoDB Local License Agreement.
`
writeFileSync(
  'public/LICENSES.txt',
  intro +
    Array.from(groups, ([key, list]) => '\n' + list.join('\n') + '\n\n' + key + '\n').join(
      '\n----------------------\n',
    ),
)
