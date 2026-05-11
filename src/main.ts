import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger } from 'nestjs-pino';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true, rawBody: true });

  // Habilitar CORS para el frontend de pruebas
  app.enableCors();

  // Habilitar logging estructurado
  app.useLogger(app.get(Logger));

  // Configuración de Swagger
  const config = new DocumentBuilder()
    .setTitle('Billing & Reconciliation Engine')
    .setDescription('API for managing subscriptions, webhooks and billing processes')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
    
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  await app.listen(3000);
}
bootstrap();
