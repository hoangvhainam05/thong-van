import 'reflect-metadata';
import { createServer, IncomingMessage, Server, ServerResponse } from 'node:http';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/http-exception.filter';
import { ChatService } from './chat/chat.service';

async function bootstrap() {
  try {
    const app = await NestFactory.create(AppModule, { abortOnError: false });
    const config = app.get(ConfigService);
    const corsOrigins = config.get<string[] | boolean>('corsOrigins', ['http://localhost:3000']);
    app.enableCors({
      origin: corsOrigins,
      methods: '*',
      allowedHeaders: '*',
    });
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.useGlobalFilters(new HttpExceptionFilter());

    const swaggerConfig = new DocumentBuilder()
      .setTitle('Thông Vân — Order & Delivery Optimization API')
      .setDescription('Hệ thống quản lý đơn hàng và tối ưu hoá giao hàng thông minh')
      .setVersion('0.1.0')
      .build();
    const swaggerDoc = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('docs', app, swaggerDoc);
    SwaggerModule.setup('api/docs', app, swaggerDoc);

    app.get(ChatService).attach(server);
    await app.init();
    return app.getHttpAdapter().getInstance();
  } catch (err: any) {
    console.error('[Bootstrap Critical Error]:', err);
    throw err;
  }
}

let application: ReturnType<typeof bootstrap> | undefined;
const server: Server = createServer((req: IncomingMessage, res: ServerResponse) => {
  application ??= bootstrap();
  void application.then((expressApp) => expressApp(req, res)).catch(() => {
    application = undefined;
    res.statusCode = 503;
    res.end('Backend unavailable');
  });
});

application = bootstrap();
void application.catch(() => { application = undefined; });
if (!process.env.VERCEL) server.listen(Number(process.env.PORT || 8000), () => console.log(`[Bootstrap] NestJS running successfully on port ${Number(process.env.PORT || 8000)}`));

export default server;
