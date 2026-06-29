import {
  OnQueueActive,
  OnQueueCompleted,
  OnQueueFailed,
  Process,
  Processor,
} from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { ItemIntelligenceService } from '../item-intelligence/item-intelligence.service';
import type { Job } from 'bull';
import { EmailRfqService } from '../email-rfq/email-rfq.service';

export interface GlobalClassificationJobData {
  limit?: number;
  tenantId?: string;
  reason?: string;
}

@Processor('email-ai-router')
export class GlobalClassificationProcessor {
  private readonly logger = new Logger('GlobalClassificationService');

  constructor(
    private readonly emailRfqService: EmailRfqService,
    private readonly itemIntelligence: ItemIntelligenceService,
    private readonly prisma: PrismaService,
  ) {}

  @Process('scan-pending')
  async handleScanPending(job: Job<GlobalClassificationJobData>): Promise<void> {
    const limit = Math.min(Math.max(Number(job.data.limit || 50), 1), 250);
    const tenantId = job.data.tenantId;

    this.logger.log(
      `Global Classification Service: processing job ${job.id || '(no-id)'} tenant=${tenantId || 'global'} limit=${limit} reason=${job.data.reason || 'scheduled'}`,
    );

    // 1) Load pending messages for this tenant (or across tenants if none specified)
    const whereBase: Record<string, unknown> = {
      direction: 'inbound',
      processing_status: 'pending',
      ...(tenantId ? { tenant_id: tenantId } : {}),
    };

    const messages = await this.prisma.message.findMany({
      where: whereBase,
      orderBy: { created_at: 'asc' },
      include: { conversation: true },
      take: limit,
    });

    if (!messages || messages.length === 0) {
      this.logger.log('No pending messages found for global classification.');
      await this.emailRfqService.processPendingMessages({ ...(tenantId ? { tenantId } : {}), limit });
      return;
    }

    // 2) Group by tenant and run batch classification per tenant
    const byTenant = new Map<string, typeof messages>();
    for (const m of messages) {
      const t = String(m.tenant_id || 'default');
      if (!byTenant.has(t)) byTenant.set(t, [] as any);
      byTenant.get(t)!.push(m as any);
    }

    for (const [tId, msgs] of byTenant.entries()) {
      try {
        const batch = msgs.map((m) => ({
          id: m.id,
          subject: String(m.conversation?.subject || ''),
          body: typeof m.raw_payload === 'object' && m.raw_payload && !(Array.isArray(m.raw_payload))
            ? String((m.raw_payload as any).body_text || m.body || '')
            : String(m.body || ''),
        }));

        const resp = await this.itemIntelligence.classifyEmails({
          tenant_id: tId,
          messages: batch,
        });

        if (!resp || !resp.items) {
          this.logger.warn(`Item intelligence returned no classification for tenant=${tId}`);
          continue;
        }

        // Persist classification and optionally extraction per message
        for (const itm of resp.items) {
          const msg = msgs.find((x) => x.id === itm.message_id);
          if (!msg) continue;

          const confidence = Number(itm.confidence || 0);
          const parsing_confidence = confidence >= 0.85 ? 'high' : confidence >= 0.6 ? 'medium' : 'low';

          const basePatch: Record<string, unknown> = {
            parsing_source: 'global_classifier',
            parsing_confidence,
            parsing_error: '',
            parsed_items: [],
            auto_rfq_created: false,
            pipeline_stage: 'classified_global',
            canonical_route: itm.route,
            canonical_route_confidence: confidence,
          };

          // If classifier suggests extraction, call extractor
          if (itm.should_extract && (itm.route === 'rfq' || itm.route === 'po')) {
            try {
              const extractResp = await this.itemIntelligence.extractEmail({
                tenant_id: tId,
                message_id: itm.message_id,
                route: itm.route === 'rfq' ? 'rfq' : 'po',
                subject: batch.find((b) => b.id === itm.message_id)?.subject || '',
                body: batch.find((b) => b.id === itm.message_id)?.body || '',
              });

              if (extractResp) {
                basePatch.parsing_source = 'global_llm_extractor';
                basePatch.parsed_items = extractResp.items || [];
                basePatch.parsing_confidence = extractResp.confidence || basePatch.parsing_confidence;
                basePatch.pipeline_stage = 'extracted_global';
              }
            } catch (e) {
              this.logger.warn(`Extraction failed for message=${itm.message_id} tenant=${tId}: ${(e as Error).message}`);
              basePatch.parsing_error = `Extraction failed: ${(e as Error).message}`;
              basePatch.pipeline_stage = 'extraction_failed_global';
            }
          }

          // Merge into raw_payload similarly to EmailRfqService.updateMessageProcessing
          const existing = await this.prisma.message.findFirst({ where: { id: msg.id }, select: { raw_payload: true } });
          const basePayload =
            existing?.raw_payload && typeof existing.raw_payload === 'object' && !Array.isArray(existing.raw_payload)
              ? (existing.raw_payload as Record<string, unknown>)
              : {};

          const merged = { ...basePayload, ...basePatch } as any;

          await this.prisma.message.update({
            where: { id: msg.id },
            data: {
              processing_status: 'parsed',
              is_processed: true,
              raw_payload: merged,
              updated_at: new Date(),
            },
          });
        }
      } catch (error: unknown) {
        this.logger.error(`Global classification failed for tenant=${tId}: ${(error as Error).message}`);
      }
    }

    // 3) Finally invoke RFQ orchestrator which will now see the canonical routing and parsed items
    await this.emailRfqService.processPendingMessages({ ...(tenantId ? { tenantId } : {}), limit });
  }

  @OnQueueActive()
  onActive(job: Job<GlobalClassificationJobData>) {
    this.logger.debug(
      `Global Classification Service job active: ${job.id || '(no-id)'} tenant=${job.data.tenantId || 'global'}`,
    );
  }

  @OnQueueCompleted()
  onCompleted(job: Job<GlobalClassificationJobData>) {
    this.logger.log(
      `Global Classification Service job completed: ${job.id || '(no-id)'} tenant=${job.data.tenantId || 'global'}`,
    );
  }

  @OnQueueFailed()
  onFailed(job: Job<GlobalClassificationJobData>, error: Error) {
    this.logger.error(
      `Global Classification Service job failed: ${job.id || '(no-id)'} tenant=${job.data.tenantId || 'global'} error=${error.message}`,
    );
  }
}
