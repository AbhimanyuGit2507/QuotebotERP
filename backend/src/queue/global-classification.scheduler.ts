import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bull';
import { Cron } from '@nestjs/schedule';
import type { Queue } from 'bull';

@Injectable()
export class GlobalClassificationScheduler {
  private readonly logger = new Logger('GlobalClassificationScheduler');
  private readonly enabled = process.env.EMAIL_GLOBAL_QUEUE_ENABLED !== 'false';

  constructor(
    @InjectQueue('email-ai-router') private readonly emailAiQueue: Queue,
  ) {
    if (this.enabled) {
      this.logger.log('✓ Global Classification Service enabled (scheduled batch routing)');
    } else {
      this.logger.log('Global Classification Service disabled (set EMAIL_GLOBAL_QUEUE_ENABLED=true to enable)');
    }
  }

  @Cron('*/30 * * * * *', {
    name: 'global-email-ai-scan',
  })
  async scheduleGlobalScan() {
    if (!this.enabled) {
      return;
    }

    const jobId = `global-email-ai-scan-${Math.floor(Date.now() / 30000)}`;
    try {
      await this.emailAiQueue.add(
        'scan-pending',
        {
          limit: Number(process.env.EMAIL_GLOBAL_QUEUE_BATCH_LIMIT || 80),
          reason: 'scheduled',
        },
        {
          jobId,
          removeOnComplete: 100,
          removeOnFail: 50,
          attempts: 3,
          backoff: {
            type: 'exponential',
            delay: 2000,
          },
        },
      );
    } catch (error) {
      this.logger.error(
        `Failed to queue global classification scan: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
