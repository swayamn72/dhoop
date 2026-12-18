# Dhoop — a sunny break between classes

A student walks out of the library at IIT Delhi at 2:15 on a December afternoon. Their next class is an hour away. The café looks sunny, but in our model that sunlight will last just 23 more minutes. Where could they sit for the whole break?

Dhoop lets them scrub through moving campus shadows, compare five places or drop a pin. It checks the sun’s path against buildings and trees for every minute of the break. In the demo, Library Green is shaded. Moving about seven metres northeast gives an estimated 79 minutes of continuous sunlight. One link lets a friend reopen the same place, date, time and duration.

The pilot uses OpenStreetMap building outlines and estimated heights and trees. Results assume clear skies. Fog, seating and access still need an in-person check.

**AWS.** We used the open-source AWS SDK for JavaScript v3 to cache daily forecasts and save seven-day plans in DynamoDB Local. AWS Lambda Powertools handles structured API error logging. The demo shows a cache hit and a saved plan read back via the SDK. The repository also includes an AWS SAM template for API Gateway, Lambda and DynamoDB. We ran the demo locally.

**Tools and credits.** OpenAI Codex and Anthropic Claude Code assisted with implementation, illustrations, tests and review. Kokoro supplied synthetic narration. Map data © OpenStreetMap contributors under ODbL 1.0. SunCalc provides solar positions. See the [full credits](../public/LICENSES.txt) and [data notes](DATA.md).

**Repository** [github.com/swayamn72/dhoop](https://github.com/swayamn72/dhoop)
