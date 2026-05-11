import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { OutboxEvent, OutboxStatus } from '../billing/entities/outbox-event.entity';

@Processor('activation_queue')
export class ActivationProcessor extends WorkerHost {
  private readonly logger = new Logger(ActivationProcessor.name);

  constructor(private dataSource: DataSource) {
    super();
  }

  async process(job: Job<any, any, string>): Promise<any> {
    this.logger.log(`Procesando job ${job.id} de tipo ${job.name}`);
    const { outboxEventId } = job.data;

    const outboxEvent = await this.dataSource.manager.findOne(OutboxEvent, { where: { id: outboxEventId } });
    if (!outboxEvent) {
      this.logger.warn(`Outbox event ${outboxEventId} no encontrado. Ignorando job.`);
      return;
    }

    try {
      if (outboxEvent.eventType === 'SEND_ACTIVATION_EMAIL') {
        await this.sendEmail(outboxEvent.payload.subscriptionId, 'Activación Exitosa');
      } else if (outboxEvent.eventType === 'SEND_PAYMENT_FAILED_EMAIL') {
        await this.sendEmail(outboxEvent.payload.subscriptionId, 'Fallo en el Pago');
      }

      // Marcar evento como procesado
      outboxEvent.status = OutboxStatus.PROCESSED;
      await this.dataSource.manager.save(OutboxEvent, outboxEvent);
      this.logger.log(`Job ${job.id} completado con éxito.`);
    } catch (error) {
      this.logger.error(`Error procesando job ${job.id}: ${error.message}`);
      // BullMQ reintentará automáticamente basado en las opciones del Job (exponential backoff)
      throw error; 
    }
  }

  // Simulación de envío de correo
  private async sendEmail(targetId: string, subject: string) {
    return new Promise((resolve, reject) => {
      setTimeout(() => {
        // Simulamos un fallo aleatorio para demostrar la resiliencia y reintentos (10% de fallo)
        if (Math.random() < 0.1) {
          return reject(new Error('Fallo simulado de conexión con el proveedor de Email (SendGrid/AWS SES)'));
        }
        this.logger.log(`📧 Correo enviado -> Asunto: [${subject}] - Ref: ${targetId}`);
        resolve(true);
      }, 500);
    });
  }
}
