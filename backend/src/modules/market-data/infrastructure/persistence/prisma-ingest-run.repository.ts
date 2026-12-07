import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../shared/database/prisma.service';
import { IngestRunRepository } from '../../application/ports/ingest-run.repository';
import { finalStatus, IngestRunRecord, isComplete, RunSummary, RunTrigger, STALE_RUN_MS } from '../../domain/ingest-run';

type RunRow = Prisma.IngestRunGetPayload<object>;

function toSummary(row: RunRow): RunSummary {
  return {
    runId: row.id,
    status: row.status as RunSummary['status'],
    jobsTotal: row.jobsTotal,
    jobsOk: row.jobsOk,
    jobsFailed: row.jobsFailed,
    jobsSkipped: row.jobsSkipped,
    seriesWritten: row.seriesWritten,
    pointsWritten: row.pointsWritten,
    errors: errorsOf(row),
  };
}

function errorsOf(row: RunRow): Record<string, string> {
  return (row.errors as Record<string, string> | null) ?? {};
}

@Injectable()
export class PrismaIngestRunRepository extends IngestRunRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async create(trigger: RunTrigger, jobsTotal: number): Promise<string> {
    const run = await this.prisma.ingestRun.create({ data: { trigger, jobsTotal } });
    return run.id;
  }

  async hasActiveRun(): Promise<boolean> {
    const active = await this.prisma.ingestRun.findFirst({
      where: { status: 'running', startedAt: { gt: new Date(Date.now() - STALE_RUN_MS) } },
      select: { id: true },
    });
    return !!active;
  }

  async recordSuccess(runId: string, series: number, points: number): Promise<void> {
    await this.prisma.ingestRun.update({
      where: { id: runId },
      data: { jobsOk: { increment: 1 }, seriesWritten: { increment: series }, pointsWritten: { increment: points } },
    });
  }

  async recordSkipped(runId: string): Promise<void> {
    await this.prisma.ingestRun.update({ where: { id: runId }, data: { jobsSkipped: { increment: 1 } } });
  }

  async recordFailure(runId: string, jobKey: string, message: string): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE "IngestRun"
      SET "jobsFailed" = "jobsFailed" + 1,
          "errors" = COALESCE("errors", '{}'::jsonb) || jsonb_build_object(${jobKey}::text, ${message.slice(0, 500)}::text)
      WHERE "id" = ${runId}`;
  }

  async finishIfComplete(runId: string): Promise<RunSummary | null> {
    const row = await this.prisma.ingestRun.findUnique({ where: { id: runId } });
    if (!row || row.status !== 'running') return null;
    if (!isComplete(row)) return null;
    const status = finalStatus(row.jobsOk, row.jobsFailed);
    const closed = await this.prisma.ingestRun.updateMany({ where: { id: runId, status: 'running' }, data: { status, finishedAt: new Date() } });
    return closed.count === 1 ? toSummary({ ...row, status }) : null;
  }

  async get(runId: string): Promise<RunSummary | null> {
    const row = await this.prisma.ingestRun.findUnique({ where: { id: runId } });
    return row ? toSummary(row) : null;
  }

  async recent(limit: number): Promise<IngestRunRecord[]> {
    const rows = await this.prisma.ingestRun.findMany({ orderBy: { startedAt: 'desc' }, take: limit });
    return rows.map((row) => ({ ...row, errors: errorsOf(row) }));
  }
}
