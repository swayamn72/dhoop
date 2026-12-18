# Dhoop

**Where can I sit in the winter sun for my whole break?** Dhoop models a walkable patch of IIT Delhi, ranks five outdoor spots by remaining sunlight and finds a nearby alternative when the shade moves in.

[Watch or download the 2 min 05 s demo](https://raw.githubusercontent.com/swayamn72/dhoop/main/docs/dhoop-demo.mp4) · [Captions](docs/dhoop-demo.srt) · [Winter Hacks writeup](docs/SUBMISSION.md) · [Data and assumptions](docs/DATA.md)

![Dhoop shows the estimated sunlight at five places on campus alongside a map with moving shadows](docs/campus.png)

## Try the demo

Use Node.js 22.12 or newer, npm and Java 17 or newer. The local path needs no AWS account, API keys or credit card. The first run downloads DynamoDB Local from AWS and checks the archive against its SHA-256 digest.

```sh
git clone https://github.com/swayamn72/dhoop.git
cd dhoop
npm ci --ignore-scripts
npm run db
```

Leave that terminal running. In a second terminal in the same folder, run `npm run dev` and open [Dhoop at 2:15 PM IST on 18 December](http://127.0.0.1:5173/?date=2026-12-18&at=855). On Windows, use `npm.cmd` if PowerShell blocks npm scripts.

1. Set the break to **60 min**. The café has just **23 min** of sun remaining.
2. Open **Library Green**. A tree blocks the sun and even the next window lasts only 51 minutes.
3. Choose **Find sun nearby**. A point roughly 7 m northeast has an estimated **79 min** of continuous sunlight, until 3:34 PM.
4. Choose **Share this spot** and create a link. Open it in a second tab. The date, duration, time and precise point return. A localhost link works on the machine running the demo.
5. Press play or drag the timeline. Try **Drop a pin**, then tap outdoors. Keyboard users can move the crosshair with arrow keys and press Enter. Shift and an arrow move faster.

The landing page follows the current IST date, defaults to a daytime break, and lets you switch to **Now**. The timeline only covers daylight. When it’s dark, Now opens the next morning. All predictions assume clear skies. The campus model estimates heights and trees and does not verify access, seating or current weather.

## Where AWS fits

| Operation | Working local demo | SAM deployment |
| --- | --- | --- |
| Serve the app and API | Vite and the shared TypeScript API | HTTP API Gateway and one Node.js Lambda |
| Read a day | AWS SDK v3 reads a versioned DynamoDB Local key, computes on a miss, then stores five sets of windows for 30 days | DynamoDB on demand with TTL |
| Share a plan | Conditional write with a random ID, consistent read and seven-day expiry | Same API using a Lambda execution role |
| Record failures | Powertools for AWS Lambda logs the route and error class | CloudWatch Logs with 14-day retention |

The app uses [AWS SDK for JavaScript](https://github.com/aws/aws-sdk-js-v3), [Powertools for AWS Lambda](https://github.com/aws-powertools/powertools-lambda-typescript) and [DynamoDB Local](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/DynamoDBLocal.html). The local API uses dummy credentials and port 8799. Keep DynamoDB Local on a trusted development machine. If it is unavailable, the browser calculates the forecast itself. Sharing requires the database.

Open **How it works** for a live database check. To see an actual record from a local share, copy the ID following `?plan=` and run `node scripts/inspect.mjs YOUR_PLAN_ID`. The inspector reads the plan and its forecast directly through the SDK.

## Verify and deploy

```sh
npm test
npm run build
npm run verify
```

The tests cover the geometry, IST calendar boundaries, duration matching, nearby search, projection, caching, input validation and expiry. Verification needs DynamoDB Local running. It invokes the bundled Lambda, checks the assets, makes two forecast requests, writes a plan and reads it independently. It deletes only its own temporary verification table.

For an optional AWS deployment, configure the SAM CLI and credentials in your own AWS account. Run `npm run build`, then `sam validate --lint` and `sam deploy --guided` in the repository root. The built `dist/` directory is already the Lambda package. The stack outputs the app URL. The template creates public endpoints, a role with GetItem and PutItem access, a DynamoDB table and a log group. Check your account’s costs and quotas before deployment. Remove the demo stack with `sam delete --stack-name YOUR_STACK` when done. This deletes its plans. The recorded demo and integration tests ran locally.

## Credits

Built for Winter Hacks 2026. OpenAI Codex and Anthropic Claude Code assisted with code, SVG illustrations, automated tests and review. The screen recording uses synthetic narration from [Kokoro-82M](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) (Apache-2.0), with FFmpeg for encoding. The app uses React, Vite, TypeScript, SunCalc, Lucide, DM Sans and Manrope. See [dependency licences](public/LICENSES.txt).

Original code is under [MIT](LICENSE). Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under ODbL 1.0. See the [adapted database](src/campus.json) and [model notes](docs/DATA.md). This is an independent campus pilot.
