export interface ValuePoint {
  timestamp: string;
  value: number;
}

/**
 * Largest-Triangle-Three-Buckets downsampling: keeps the first and last
 * points and, in each bucket, the point that best preserves the shape.
 */
export function downsample(data: ValuePoint[], target: number): ValuePoint[] {
  if (data.length <= target) return data;
  const result = [data[0]];
  const bucketSize = (data.length - 2) / (target - 2);
  let prev = 0;
  for (let i = 1; i < target - 1; i++) {
    const bucket = bucketBounds(i, bucketSize, data.length);
    const nextBucket = bucketBounds(i + 1, bucketSize, data.length);
    prev = largestTriangle(data, bucket.start, bucket.end, prev, average(data, nextBucket.start, nextBucket.end));
    result.push(data[prev]);
  }
  result.push(data[data.length - 1]);
  return result;
}

function bucketBounds(i: number, size: number, length: number): { start: number; end: number } {
  return { start: Math.floor((i - 1) * size) + 1, end: Math.min(Math.floor(i * size) + 1, length - 1) };
}

/** Mean index and value of data[start, end). */
function average(data: ValuePoint[], start: number, end: number): { x: number; y: number } {
  let x = 0;
  let y = 0;
  for (let j = start; j < end; j++) {
    x += j;
    y += data[j].value;
  }
  const count = end - start;
  return count > 0 ? { x: x / count, y: y / count } : { x: 0, y: 0 };
}

/** Index in [start, end) forming the largest triangle with the previous point and the next bucket's mean. */
function largestTriangle(data: ValuePoint[], start: number, end: number, prev: number, next: { x: number; y: number }): number {
  let maxArea = -1;
  let best = start;
  const prevY = data[prev].value;
  for (let j = start; j < end; j++) {
    const area = Math.abs((prev - next.x) * (data[j].value - prevY) - (prev - j) * (next.y - prevY));
    if (area > maxArea) {
      maxArea = area;
      best = j;
    }
  }
  return best;
}

/** One point per UTC day (that day's last), oldest first: syncs can snapshot many times a day. */
export function lastPerDay(data: ValuePoint[]): ValuePoint[] {
  const byDay = new Map<string, ValuePoint>();
  for (const p of data) byDay.set(p.timestamp.slice(0, 10), p);
  return [...byDay.values()];
}
