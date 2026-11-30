import { NestFactory } from '@nestjs/core';
import { StandardSchemaValidationPipe } from '@nestjs/common';
import { WsAdapter } from '@nestjs/platform-ws';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { AppModule, ObserveInstrument } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    instrument: ObserveInstrument,
  });
  // Behind one proxy (ngrok, a load balancer): the client's IP for rate limits, and
  // https in req.protocol.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  // Security headers. The two HTML pages (/u/:name, /call) set their own CSP.
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(
    helmet.contentSecurityPolicy({
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'none'"],
      },
    }),
  );
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  app.useWebSocketAdapter(new WsAdapter(app));
  // The mobile app sends a bearer token (no cookies), so any origin is fine here.
  app.enableCors();
  app.enableShutdownHooks();
  // 0.0.0.0 so a phone on the same Wi-Fi can reach the dev server.
  await app.listen(process.env.PORT ?? 3000, '0.0.0.0');
}
await bootstrap();
