import { Controller, Post, Body } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ApiTags } from '@nestjs/swagger';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private jwtService: JwtService) {}

  @Post('login')
  login() {
    const payload = { username: 'testuser', sub: 'user_123', roles: ['user'] };
    return {
      access_token: this.jwtService.sign(payload),
    };
  }
}
