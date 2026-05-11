import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { DataSource } from 'typeorm';
import { OutboxEvent, OutboxStatus } from './entities/outbox-event.entity';

@Injectable()
export class OutboxRelayService {
  private readonly logger = new Logger(OutboxRelayService.name);

  constructor(
    @InjectQueue('activation_queue') private activationQueue: Queue,
    private dataSource: DataSource
  ) {}

  // Revisar la tabla cada 10 segundos
  @Cron(CronExpression.EVERY_10_SECONDS)
  async relayPendingEvents() {
    // Usamos transaction con SKIP LOCKED para evitar concurrencia si escalamos horizontalmente
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // Obtenemos los pendientes (limitado a 50 por batch)
      const pendingEvents = await queryRunner.manager
        .createQueryBuilder(OutboxEvent, 'event')
        .where('event.status = :status', { status: OutboxStatus.PENDING })
        .limit(50)
        .setLock('pessimistic_write')
        .setOnLocked('skip_locked')
        .getMany();

      for (const event of pendingEvents) {
        this.logger.log(`Encolando evento ${event.id} en BullMQ...`);
        // Encolar con Exponential Backoff
        await this.activationQueue.add('process_outbox', { outboxEventId: event.id }, {
          attempts: 5,
          backoff: { type: 'exponential', delay: 2000 }
        });

        // Lo marcamos como PROCESSED para no re-encolarlo (BullMQ ahora se encarga de reintentar si falla)
        event.status = OutboxStatus.PROCESSED;
        await queryRunner.manager.save(OutboxEvent, event);
      }

      await queryRunner.commitTransaction();
    } catch (err) {
      this.logger.error('Error en Outbox Relay', err.stack);
      await queryRunner.rollbackTransaction();
    } finally {
      await queryRunner.release();
    }
  }
}
