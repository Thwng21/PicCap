import { NestFactory } from '@nestjs/core';
import { StandardSchemaValidationPipe } from '@nestjs/common';
import { WsAdapter } from '@nestjs/platform-ws';
import { AppModule, ObserveInstrument } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
  });
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  app.useWebSocketAdapter(new WsAdapter(app));
  // The mobile app sends a bearer token (no cookies), so any origin is fine here.
  app.enableCors();
  app.enableShutdownHooks();
  // 0.0.0.0 so a phone on the same Wi-Fi can reach the dev server.
  await app.listen(process.env.PORT ?? 3000, '0.0.0.0');
}
await bootstrap();
