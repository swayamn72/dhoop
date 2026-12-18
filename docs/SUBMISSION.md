# Dhoop — a sunnier way to class

A student leaving IIT Delhi’s library at 2:15 PM on a cold December afternoon has a choice. Would they walk 14 seconds longer for 53 more seconds in the sun?

**Sun walks** compares 22 paths to Central Avenue in the demo. We check where buildings and trees cast shade as the student reaches each stretch, limiting detours to 35%. The shortest walk takes 3m 15s, with 66% in direct sun under clear skies. The sunniest takes 3m 29s, with 87% in sun.

**Sunny spots** helps between classes. At the same time, the coffee corner has just 23 minutes of sun left. For an hour-long break near shaded Library Green, Dhoop finds a pin seven metres northeast with 79 minutes of modelled sunlight. A friend can reopen the plan from a link.

Open-Meteo forecasts flag fog and cloud. Heights and trees are estimated. Two dated photos helped us spot a missing walkway, and students can check a prediction on site.

**AWS** powers the local demo through the open-source AWS SDK for JavaScript v3 and Powertools for AWS Lambda. DynamoDB Local caches routes, weather and daily sunlight windows and stores seven-day plans. The video shows a saved pin read back through the SDK and the packaged Lambda handler passing integration checks. The repository includes an AWS SAM template for cloud deployment.

**Tools and credits** include OpenAI Codex and Anthropic Claude Code for implementation, illustrations, tests and review, plus Kokoro for synthetic narration. Map data © OpenStreetMap contributors under ODbL 1.0. Weather data by Open-Meteo under CC BY 4.0. Solar positions by SunCalc. See the [credits](../public/LICENSES.txt) and [model notes](DATA.md).

**Repository** [github.com/swayamn72/dhoop](https://github.com/swayamn72/dhoop)
