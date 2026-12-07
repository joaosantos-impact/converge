/**
 * A counter bumped after every ingest run that wrote data. Cache keys include
 * it, so a bump invalidates every cached metric in every process at once.
 */
export abstract class DataVersion {
  abstract current(): Promise<number>;
  abstract bump(): Promise<number>;
}
