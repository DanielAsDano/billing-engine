import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { PaymentRecord, PaymentStatus } from './entities/payment-record.entity';
import { Subscription, SubscriptionStatus } from './entities/subscription.entity';
import { OutboxEvent, OutboxStatus } from './entities/outbox-event.entity';

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(private dataSource: DataSource) {}

  /**
   * Maneja el caso de éxito en un cobro utilizando Transacciones ACID.
   * Garantiza que el registro de pago, la activación y el evento en la cola se realicen juntos.
   */
  async handlePaymentSuccess(invoiceId: string, subscriptionId: string, amount: number, currency: string) {
    this.logger.log(`Iniciando procesamiento de pago exitoso para invoice: ${invoiceId}`);

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // 1. Guardar o actualizar registro de pago
      let paymentRecord = await queryRunner.manager.findOne(PaymentRecord, { where: { stripeInvoiceId: invoiceId } });
      if (!paymentRecord) {
        paymentRecord = queryRunner.manager.create(PaymentRecord, {
          stripeInvoiceId: invoiceId,
          stripeSubscriptionId: subscriptionId,
          amount: amount,
          currency: currency,
          status: PaymentStatus.SUCCESS,
        });
      } else {
        paymentRecord.status = PaymentStatus.SUCCESS;
      }
      await queryRunner.manager.save(PaymentRecord, paymentRecord);

      // 2. Activar suscripción relacionada
      await queryRunner.manager.update(
        Subscription,
        { stripeSubscriptionId: subscriptionId },
        { status: SubscriptionStatus.ACTIVE, currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) } // Aproximación 30 días
      );

      // 3. Generar evento Outbox para que se mande el email de forma resiliente
      const outboxEvent = queryRunner.manager.create(OutboxEvent, {
        eventType: 'SEND_ACTIVATION_EMAIL',
        payload: { invoiceId, subscriptionId },
        status: OutboxStatus.PENDING,
      });
      await queryRunner.manager.save(OutboxEvent, outboxEvent);

      await queryRunner.commitTransaction();
      this.logger.log(`Transacción completada para invoice: ${invoiceId}`);
    } catch (error) {
      this.logger.error(`Error procesando invoice ${invoiceId}, realizando rollback. Error: ${error.message}`, error.stack);
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Maneja el caso de fallo en un cobro.
   */
  async handlePaymentFailed(invoiceId: string, subscriptionId: string, errorDetails: any) {
    this.logger.log(`Iniciando procesamiento de pago fallido para invoice: ${invoiceId}`);

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // Registrar pago fallido
      const paymentRecord = queryRunner.manager.create(PaymentRecord, {
        stripeInvoiceId: invoiceId,
        stripeSubscriptionId: subscriptionId,
        amount: 0, // o leer de errorDetails
        currency: 'usd',
        status: PaymentStatus.FAILED,
        errorDetails: errorDetails
      });
      await queryRunner.manager.save(PaymentRecord, paymentRecord);

      // Marcar suscripción como PAST_DUE
      await queryRunner.manager.update(
        Subscription,
        { stripeSubscriptionId: subscriptionId },
        { status: SubscriptionStatus.PAST_DUE }
      );

      // Evento Outbox para notificar al usuario que actualice su método de pago
      const outboxEvent = queryRunner.manager.create(OutboxEvent, {
        eventType: 'SEND_PAYMENT_FAILED_EMAIL',
        payload: { invoiceId, subscriptionId },
        status: OutboxStatus.PENDING,
      });
      await queryRunner.manager.save(OutboxEvent, outboxEvent);

      await queryRunner.commitTransaction();
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }
}
