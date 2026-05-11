import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { ScheduleModule } from '@nestjs/schedule';
import { User } from './entities/user.entity';
import { Subscription } from './entities/subscription.entity';
import { PaymentRecord } from './entities/payment-record.entity';
import { OutboxEvent } from './entities/outbox-event.entity';
import { BillingController } from './billing.controller';
import { BillingService } from './billing.service';
import { ActivationProcessor } from './activation.processor';
import { OutboxRelayService } from './outbox-relay.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, Subscription, PaymentRecord, OutboxEvent]),
    BullModule.registerQueue({
      name: 'activation_queue',
    }),
    ScheduleModule.forRoot(),
  ],
  controllers: [BillingController],
  providers: [BillingService, ActivationProcessor, OutboxRelayService],
  exports: [BillingService],
})
export class BillingModule {}
