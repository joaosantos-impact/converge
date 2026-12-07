/** When each account last scanned every listed coin (shared by all workers). */
export abstract class ScanLog {
  abstract lastFullScan(accountId: string): Promise<number | null>;
  abstract recordFullScan(accountId: string, at: number): Promise<void>;
}
