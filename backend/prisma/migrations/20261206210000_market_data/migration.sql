-- CreateTable
CREATE TABLE "Series" (
    "id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "jobKey" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "unit" TEXT,
    "frequency" TEXT NOT NULL,
    "firstDay" INTEGER,
    "lastDay" INTEGER,
    "points" INTEGER NOT NULL DEFAULT 0,
    "lastIngestAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Series_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeriesChunk" (
    "seriesId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "days" INTEGER[],
    "values" DOUBLE PRECISION[],

    CONSTRAINT "SeriesChunk_pkey" PRIMARY KEY ("seriesId","year")
);

-- CreateTable
CREATE TABLE "IngestRun" (
    "id" TEXT NOT NULL,
    "trigger" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'running',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "jobsOk" INTEGER NOT NULL DEFAULT 0,
    "jobsFailed" INTEGER NOT NULL DEFAULT 0,
    "jobsSkipped" INTEGER NOT NULL DEFAULT 0,
    "seriesWritten" INTEGER NOT NULL DEFAULT 0,
    "pointsWritten" INTEGER NOT NULL DEFAULT 0,
    "errors" JSONB,

    CONSTRAINT "IngestRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Series_source_idx" ON "Series"("source");

-- CreateIndex
CREATE INDEX "Series_jobKey_idx" ON "Series"("jobKey");

-- CreateIndex
CREATE INDEX "IngestRun_startedAt_idx" ON "IngestRun"("startedAt");

-- AddForeignKey
ALTER TABLE "SeriesChunk" ADD CONSTRAINT "SeriesChunk_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "Series"("id") ON DELETE CASCADE ON UPDATE CASCADE;

