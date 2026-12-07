-- Ingest runs are now executed job by job by workers (via Kafka); the run
-- record needs the number of jobs requested to know when it is finished.
ALTER TABLE "IngestRun" ADD COLUMN "jobsTotal" INTEGER NOT NULL DEFAULT 0;
