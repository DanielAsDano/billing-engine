import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { LoggerModule } from 'nestjs-pino';
import { dataSourceOptions } from './database/data-source';
import { HealthModule } from './health/health.module';
import { BillingModule } from './billing/billing.module';
import { WebhooksModule } from './webhooks/webhooks.module';
import { AuthModule } from './auth/auth.module';

@Module({
  imports: [
    // Logger estructurado
    LoggerModule.forRoot({
      pinoHttp: {
        transport: process.env.NODE_ENV !== 'production' ? { target: 'pino-pretty' } : undefined,
      },
    }),
    
    // Configuración Base de Datos con TypeORM
    TypeOrmModule.forRoot(dataSourceOptions),
    
    // Configuración Cola de Tareas (Redis)
    BullModule.forRoot({
      connection: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379', 10),
      },
    }),
    
    // Aquí irán los submódulos: BillingModule, WebhooksModule, HealthModule
    HealthModule,
    BillingModule,
    WebhooksModule,
    AuthModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
