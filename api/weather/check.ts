import type { IncomingMessage, ServerResponse } from 'node:http';
import { dispatchNodeApi, handleWeatherCheck } from '../../server/apiHandlers.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await dispatchNodeApi(req, res, {
    allowedMethods: ['POST'],
    handler: handleWeatherCheck,
  });
}
