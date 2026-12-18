# Dhoop

**Would you walk 14 seconds longer for 53 more seconds of winter sun?** At 2:15 PM on 18 December 2026, that's the trade-off Dhoop predicts for a student walking from the library to Central Avenue at IIT Delhi. Dhoop also finds a place to sit that stays sunny for a whole break.

[Watch or download the 2 min 06 s demo](https://raw.githubusercontent.com/swayamn72/dhoop/main/docs/dhoop-demo.mp4) · [Captions](docs/dhoop-demo.srt) · [Winter Hacks writeup](docs/SUBMISSION.md) · [Data and assumptions](docs/DATA.md)

![Dhoop compares the shortest and sunniest paths from Library west to Central Avenue, with orange for sunlight and blue for shade](docs/walk.png)

## Try the demo

Use Node.js 22.12 or newer, npm and Java 17 or newer. The local path needs no AWS account, API keys or credit card. The first run downloads DynamoDB Local from AWS and checks the archive against its SHA-256 digest.

```sh
git clone https://github.com/swayamn72/dhoop.git
cd dhoop
npm ci --ignore-scripts
npm run db
```

Leave that terminal running. In a second terminal in the same folder, run `npm run dev`. On Windows, use `npm.cmd` if PowerShell blocks npm scripts.

### Walk from the library to class

Open [Sun walks at 2:15 PM IST on 18 December](http://127.0.0.1:5173/?from=library&to=avenue&date=2026-12-18&at=855&choice=sunny). Switch between the two route cards. Orange sections show where sunlight could reach you and blue sections show shade. The dashed line is the other option.

| Across 22 eligible paths | Distance | Walking time | In sun if clear | Share in sun |
| --- | ---: | ---: | ---: | ---: |
| Shortest | 244 m | 3m 15s | 2m 08s | 66% |
| Sunniest | 261 m | 3m 29s | 3m 01s | 87% |

Drag the timeline to change the departure time, swap the endpoints or pick another pair of stops. Dhoop checks the sun as you reach each stretch. It ranks by the fraction of the walk in direct sun and caps detours at 35%. **Share walk** creates a link with the route settings.

### Find a full hour of sunlight

Open [Sunny spots at the same time](http://127.0.0.1:5173/?date=2026-12-18&at=855).

1. Set the break to **60 min**. The café has just **23 min** of sun remaining.
2. Open **Library Green**. A tree blocks the sun and even the next window lasts only 51 minutes.
3. Choose **Find sun nearby**. A point roughly 7 m northeast has an estimated **79 min** of continuous sunlight, until 3:34 PM.
4. Choose **Share this spot** and create a link. Open it in a second tab. The date, duration, time and precise point return. A localhost link works on the machine running the demo.
5. Press play or drag the timeline. Try **Drop a pin**, then tap outdoors. Keyboard users can move the crosshair with arrow keys and press Enter. Shift and an arrow move faster.

![Five places on campus ranked by remaining sunlight alongside a map with moving shadows](docs/campus.png)

### Check conditions

Choose **Now** to jump to the current time in Delhi or the next morning after dark. Open the weather chip for hourly cloud cover, visibility and expected sunshine during your walk or break. Fog or heavy cloud triggers a warning. Outside the forecast window or when data is missing, **Model only** means you can still explore clear-sky shadows.

Building heights and tree canopies are estimates. Check access and seating on site. **How it works → Compare with campus photos** shows two scene comparisons and a missing walkway. In clear weather, open any spot and use **Check a shadow on campus** to compare what you see with the prediction at the actual time. Reports stay on that device.

## Where AWS fits

| Operation | Working local demo | SAM deployment |
| --- | --- | --- |
| Serve the app and API | Vite and the shared TypeScript API | HTTP API Gateway and one Node.js Lambda |
| Read a day | AWS SDK v3 reads a versioned DynamoDB Local key, computes on a miss, then stores five sets of windows for 30 days | DynamoDB on demand with TTL |
| Compare walks | Cache each stop pair, date and departure minute for 24 hours in DynamoDB Local | Same versioned keys and TTL in DynamoDB |
| Fetch weather | Cache one campus forecast for 15 minutes and reuse it for at most an hour if a refresh fails | Lambda fetches Open-Meteo and uses the same DynamoDB cache |
| Share a plan | Conditional write with a random ID, consistent read and seven-day expiry | Same API using a Lambda execution role |
| Record failures | Powertools for AWS Lambda logs the route and error class | CloudWatch Logs with 14-day retention |

The app uses [AWS SDK for JavaScript](https://github.com/aws/aws-sdk-js-v3), [Powertools for AWS Lambda](https://github.com/aws-powertools/powertools-lambda-typescript) and [DynamoDB Local](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/DynamoDBLocal.html). The local API uses dummy credentials and port 8799. Keep DynamoDB Local on a trusted development machine. If it is unavailable, the browser calculates shadows and routes. Sharing a saved spot requires the database. Walk links encode the parameters directly. Both types of localhost links work only on the computer running the demo.

Open **How it works** for a live database check. To see an actual record from a local share, copy the ID following `?plan=` and run `node scripts/inspect.mjs YOUR_PLAN_ID`. The inspector reads the plan and its forecast directly through the SDK.

## Verify and deploy

```sh
npm test
npm run build
npm run verify
```

The tests cover geometry, IST calendar boundaries, duration matching, nearby search, projection, all 15 pairs of stops in both directions, weather aggregation, caching and expiry. Verification needs DynamoDB Local running. It invokes the bundled Lambda handler, checks the assets, reproduces the route comparison above, confirms cache hits, writes a plan and reads it independently. It deletes only its own temporary verification table. Run `npm run verify -- --weather` to additionally fetch a live Open-Meteo forecast and compare it with the stored record.

For an optional AWS deployment, configure the SAM CLI and credentials in your own AWS account. Run `npm run build`, then `sam validate --lint` and `sam deploy --guided` in the repository root. The built `dist/` directory is already the Lambda package. The stack outputs the app URL. The template creates public endpoints, a role with GetItem and PutItem access, a DynamoDB table and a log group. Check your account’s costs and quotas before deployment. Remove the demo stack with `sam delete --stack-name YOUR_STACK` when done. This deletes its plans. The recorded demo and integration tests ran locally.

## Credits

Built for Winter Hacks 2026. OpenAI Codex and Anthropic Claude Code assisted with code, SVG illustrations, automated tests and review. The screen recording uses synthetic narration from [Kokoro-82M](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) (Apache-2.0), with FFmpeg for encoding. The app uses React, Vite, TypeScript, SunCalc, Lucide, DM Sans and Manrope. See [dependency licences](public/LICENSES.txt).

Original code is under [MIT](LICENSE). Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under ODbL 1.0. Weather data by [Open-Meteo](https://open-meteo.com/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), aggregated for each walk or break. See the [adapted database](src/campus.json) and [model notes](docs/DATA.md). This is an independent campus pilot.
