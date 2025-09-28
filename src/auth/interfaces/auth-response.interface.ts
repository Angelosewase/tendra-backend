import { ApiProperty } from '@nestjs/swagger';

export class AuthResponse {
  @ApiProperty({
    description: 'JWT access token for authentication',
    example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
  })
  access_token: string;

  @ApiProperty({
    description: 'User information',
    type: 'object',
    properties: {
      id: {
        type: 'string',
        description: 'Unique user identifier',
        example: '507f1f77bcf86cd799439011',
      },
      email: {
        type: 'string',
        description: 'User email address',
        example: 'user@example.com',
      },
      firstName: {
        type: 'string',
        description: 'User first name',
        example: 'John',
      },
      lastName: {
        type: 'string',
        description: 'User last name',
        example: 'Doe',
      },
    },
  })
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
  };
}
