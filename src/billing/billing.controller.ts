import { Controller, Post, Body, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

class CreateSubscriptionDto {
  planId: string;
  paymentMethodId: string;
}

@ApiTags('Billing')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('billing')
export class BillingController {
  
  @Post('subscribe')
  @ApiOperation({ summary: 'Inicia una nueva suscripción para el usuario actual' })
  async subscribe(@Body() dto: CreateSubscriptionDto, @Req() req: any) {
    // Aquí iría la lógica de llamar a Stripe para crear el Customer y la Subscripción
    // Luego guardar la intención en la Base de Datos.
    // Como la lógica fuerte está en el webhook, aquí retornamos un status pendiente.
    return {
      message: 'Suscripción iniciada, esperando confirmación de pago',
      status: 'pending'
    };
  }
}
