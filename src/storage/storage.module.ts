import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { StorageService } from './storage.service';

@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: StorageService,
      useFactory: (configService: ConfigService) => {
        const config = {
          accountId: configService.get<string>('R2_ACCOUNT_ID') || '',
          accessKeyId: configService.get<string>('R2_ACCESS_KEY_ID') || '',
          secretAccessKey: configService.get<string>('R2_SECRET_ACCESS_KEY') || '',
          bucketName: configService.get<string>('R2_BUCKET_NAME') || 'tendra-storage',
          publicUrl: configService.get<string>('R2_PUBLIC_URL'),
        };
        return new StorageService(config);
      },
      inject: [ConfigService],
    },
  ],
  exports: [StorageService],
})
export class StorageModule {}
