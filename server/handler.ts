// server/handler.ts
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { makeApi, type ApiResponse } from './api';

type HttpApiV2Event = {
  rawPath: string;
  body?: string;
  isBase64Encoded?: boolean;
  requestContext: { http: { method: string } };
};

const endpoint = process.env.DYNAMO_ENDPOINT;

const client = endpoint
  ? new DynamoDBClient({
      endpoint,
      region: 'local',
      credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
    })
  : new DynamoDBClient({}); // Lambda runtime region + role credentials

const doc = DynamoDBDocumentClient.from(client, { marshallOptions: { removeUndefinedValues: true } });
const api = makeApi(doc, process.env.TABLE_NAME ?? 'DhoopLocal');

export async function handler(event: HttpApiV2Event): Promise<ApiResponse> {
  const body =
    event.body === undefined
      ? undefined
      : event.isBase64Encoded
        ? Buffer.from(event.body, 'base64').toString('utf8')
        : event.body;
  return api(event.requestContext.http.method.toUpperCase(), event.rawPath, body);
}
