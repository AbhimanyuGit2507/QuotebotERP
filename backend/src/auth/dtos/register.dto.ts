import { IsEmail, IsOptional, IsString, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RegisterDto {
  @ApiPropertyOptional({
    description:
      'Tenant ID to register under. If omitted, a new workspace is created.',
    example: 'tenant_abc123',
  })
  @IsOptional()
  @IsString({ message: 'Tenant ID must be a string' })
  tenant_id?: string;

  @ApiProperty({
    description: 'User email address',
    example: 'newuser@company.com',
  })
  @IsEmail({}, { message: 'Email must be a valid email address' })
  email!: string;

  @ApiProperty({ description: 'Full name of the user', example: 'John Doe' })
  @IsString({ message: 'Name must be a string' })
  @MinLength(2, { message: 'Name must be at least 2 characters long' })
  name!: string;

  @ApiProperty({
    description: 'Password (min 8 characters)',
    example: 'SecureP@ss123',
  })
  @IsString({ message: 'Password must be a string' })
  @MinLength(8, { message: 'Password must be at least 8 characters long' })
  password!: string;
}
