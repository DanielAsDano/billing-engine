import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BillingModule } from '../../../src/billing/billing.module';
import { WebhooksModule } from '../../../src/webhooks/webhooks.module';
import { DataSource } from 'typeorm';
import { User } from '../../../src/billing/entities/user.entity';
import { Subscription, SubscriptionStatus } from '../../../src/billing/entities/subscription.entity';
import { PaymentRecord, PaymentStatus } from '../../../src/billing/entities/payment-record.entity';
import { OutboxEvent } from '../../../src/billing/entities/outbox-event.entity';
import { WebhooksController } from '../../../src/webhooks/webhooks.controller';

describe('Billing Payment Flow (Integration)', () => {
  let moduleRef: TestingModule;
  let dataSource: DataSource;
  let webhooksController: WebhooksController;

  beforeAll(async () => {
    // Setup Testing Module with SQLite in-memory para testing rápido
    moduleRef = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'sqlite',
          database: ':memory:',
          entities: [User, Subscription, PaymentRecord, OutboxEvent],
          synchronize: true, // Útil para tests, no en prod
        }),
        BillingModule,
        WebhooksModule,
      ],
    })
    // En un caso real mockeamos BullMQ para no requerir Redis en el test
    .overrideProvider('BullQueue_activation_queue')
    .useValue({ add: jest.fn() })
    .compile();

    dataSource = moduleRef.get<DataSource>(DataSource);
    webhooksController = moduleRef.get<WebhooksController>(WebhooksController);
  });

  afterAll(async () => {
    await dataSource.destroy();
    await moduleRef.close();
  });

  afterEach(async () => {
    // Limpiar BD entre tests
    const entities = dataSource.entityMetadatas;
    for (const entity of entities) {
      const repository = dataSource.getRepository(entity.name);
      await repository.query(`DELETE FROM ${entity.tableName}`);
    }
  });

  it('should successfully process a subscription and activate membership via webhook', async () => {
    // 1. Arrange: Crear un usuario y suscripción inactiva
    const user = await dataSource.manager.save(User, { email: 'test@example.com', name: 'Test' });
    const subscription = await dataSource.manager.save(Subscription, { 
      user, 
      planId: 'plan_123', 
      stripeSubscriptionId: 'sub_123',
      status: SubscriptionStatus.INACTIVE
    });

    // 2. Act: Simular webhook invoice.payment_succeeded
    const fakeRequest = { rawBody: {} } as any;
    // mock signature logic handled in controller dev env logic or we mock it entirely
    // Llama directamente al método del servicio para simular el éxito del webhook
    const billingService = moduleRef.get('BillingService');
    await billingService.handlePaymentSuccess('in_123', 'sub_123', 5000, 'usd');

    // 3. Assert: Verificar que la transacción en DB se aplicó
    const updatedSub = await dataSource.manager.findOne(Subscription, { where: { stripeSubscriptionId: 'sub_123' }});
    expect(updatedSub.status).toBe(SubscriptionStatus.ACTIVE);

    const payment = await dataSource.manager.findOne(PaymentRecord, { where: { stripeInvoiceId: 'in_123' }});
    expect(payment).toBeDefined();
    expect(payment.status).toBe(PaymentStatus.SUCCESS);

    const outboxEvent = await dataSource.manager.findOne(OutboxEvent, { where: { eventType: 'SEND_ACTIVATION_EMAIL' }});
    expect(outboxEvent).toBeDefined();
    expect(outboxEvent.payload.subscriptionId).toBe('sub_123');
  });

  it('should rollback transaction if activation fails (simulate DB failure)', async () => {
    const user = await dataSource.manager.save(User, { email: 'fail@example.com', name: 'FailTest' });
    await dataSource.manager.save(Subscription, { 
      user, planId: 'plan_123', stripeSubscriptionId: 'sub_fail', status: SubscriptionStatus.INACTIVE
    });

    const billingService = moduleRef.get('BillingService');
    
    // Forzamos un error mockeando el manager update
    const originalUpdate = dataSource.manager.update;
    jest.spyOn(dataSource.manager, 'update').mockImplementationOnce(() => {
      throw new Error('Simulated DB Failure');
    });

    // Act
    await expect(billingService.handlePaymentSuccess('in_fail', 'sub_fail', 5000, 'usd'))
      .rejects.toThrow('Simulated DB Failure');

    // Assert: Rollback
    const payment = await dataSource.manager.findOne(PaymentRecord, { where: { stripeInvoiceId: 'in_fail' }});
    expect(payment).toBeNull(); // No debió guardarse porque hubo rollback

    const outboxEvent = await dataSource.manager.findOne(OutboxEvent, { where: { eventType: 'SEND_ACTIVATION_EMAIL' }});
    expect(outboxEvent).toBeNull(); // Tampoco debe haber evento
    
    // Restaurar el mock
    dataSource.manager.update = originalUpdate;
  });
});
