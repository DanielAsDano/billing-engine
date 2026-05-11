# Documentación Técnica: Billing & Reconciliation Engine

## Arquitectura del Sistema
La arquitectura de este proyecto sigue un patrón modular basado en **NestJS**. Está diseñado pensando en la resiliencia y el aislamiento de responsabilidades.

### Módulos Principales
1. **AppModule**: Orquestador central. Configura TypeORM (Postgres), BullMQ (Redis) y NestJS-Pino para logging estructurado.
2. **AuthModule**: Gestión de la seguridad de la API. Implementa Passport y tokens JWT para proteger endpoints críticos como el de creación de suscripciones.
3. **BillingModule**: Contiene la lógica core de negocio. Define las entidades como `Subscription`, `PaymentRecord`, `User` y `OutboxEvent`.
4. **WebhooksModule**: Recibe, verifica y delega los eventos externos (principalmente de Stripe).
5. **HealthModule**: Exponer el endpoint `/health` para la monitorización de infraestructura (liveness y readiness probes).

## Patrón Outbox
El **Outbox Pattern** se utiliza para lograr consistencia final sin bloquear el flujo principal y garantizar que todo cambio en base de datos dispare un evento a sistemas externos (ej: notificaciones por correo o actualización de métricas), incluso si la cola de mensajes colapsa temporalmente.

**Flujo:**
1. Cuando ocurre un evento de facturación (ej: Pago exitoso), se registra el impacto en la entidad `PaymentRecord` y al mismo tiempo (dentro de la misma transacción de TypeORM) se crea un registro en la tabla `outbox_events` con el estado `PENDING`.
2. Un *Cron Job* o servicio Relay lee periódicamente los registros de la tabla `outbox_events` con estado `PENDING`.
3. Envía los mensajes de manera asíncrona a la cola de BullMQ.
4. Una vez que BullMQ acepta la tarea, el registro en `outbox_events` se marca como `PROCESSED`.
Si Redis se cae, los eventos quedan a salvo en PostgreSQL y se procesarán cuando el servicio se recupere.

## Procesamiento de Webhooks (Stripe)
- El endpoint `/webhooks/stripe` utiliza **Raw Body Buffering** configurado en `main.ts` para poder validar criptográficamente que la firma de Stripe sea real y no haya sido manipulada.
- En entornos locales o de pruebas (`NODE_ENV=test` o simulaciones con firmas prefijadas), el sistema omite el SDK de validación de firmas de Stripe para facilitar las pruebas manuales o automatizadas, aceptando el Body convertido a JSON normal.

## Esquema de Base de Datos
- **Users**: Registro de clientes.
- **Subscriptions**: Almacena los planes contratados y estados (`ACTIVE`, `INACTIVE`, `CANCELED`, `PAST_DUE`).
- **Payment_Records**: Registra el historial de facturas, montos, y estado del cobro. Está diseñado para ser la fuente de la verdad financiera.
- **Outbox_Events**: Cola persistida en la DB para el despachador de eventos asíncronos.
