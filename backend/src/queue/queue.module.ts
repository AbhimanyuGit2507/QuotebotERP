import { Module, forwardRef } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { EmailSyncProcessor } from './email-sync.processor';
import { GlobalClassificationProcessor } from './global-classification.processor';
import { EventsModule } from '../events/events.module';
import { EmailModule } from '../email/email.module';
import { EmailRfqModule } from '../email-rfq/email-rfq.module';
import { ItemIntelligenceModule } from '../item-intelligence/item-intelligence.module';
import { PrismaService } from '../prisma.service';
import { GlobalClassificationScheduler } from './global-classification.scheduler';

@Module({
  imports: [
    BullModule.forRoot({
      redis: process.env.REDIS_URL || 'redis://localhost:6379',
    }),
    BullModule.registerQueue({
      name: 'email-sync',
    }),
    BullModule.registerQueue({
      name: 'email-ai-router',
    }),
    EventsModule,
    forwardRef(() => EmailModule),
    forwardRef(() => EmailRfqModule),
    ItemIntelligenceModule,
  ],
  providers: [EmailSyncProcessor, GlobalClassificationProcessor, GlobalClassificationScheduler, PrismaService],
  exports: [BullModule],
})
export class QueueModule {}
