'use client';

import { useEffect, useMemo, useState } from 'react';

/** A coin's last trade against USDT on Binance, and the 24h window around it. */
export interface LiveTicker {
  price: number;
  /** The price before the last change, to flash the cell up or down. */
  prev: number;
  open24h: number;
  high24h: number;
  low24h: number;
}

const STREAM_URL = 'wss://stream.binance.com:9443/stream?streams=';
/** Binance sends about one update per second; React re-renders at most this often. */
const FLUSH_MS = 1000;
const RECONNECT_MS = 5000;
const SYMBOL_RE = /^[A-Z0-9]{2,12}$/;

interface MiniTicker {
  s: string;
  c: string;
  o: string;
  h: string;
  l: string;
}

/**
 * Live prices for these coin symbols (BTC, ETH…), from Binance's public stream.
 * Symbols Binance does not list simply never appear in the map.
 */
export function useLiveTickers(symbols: string[]): { tickers: Map<string, LiveTicker>; live: boolean } {
  const key = useMemo(() => [...new Set(symbols.map((s) => s.toUpperCase()).filter((s) => SYMBOL_RE.test(s)))].sort().join(','), [symbols]);
  const [tickers, setTickers] = useState<Map<string, LiveTicker>>(() => new Map());
  const [live, setLive] = useState(false);

  useEffect(() => {
    if (!key) return;
    const latest = new Map<string, LiveTicker>();
    let ws: WebSocket | null = null;
    let flush: number | undefined;
    let retry: number | undefined;
    let disposed = false;

    const onTicker = (t: MiniTicker) => {
      const symbol = t.s.replace(/USDT$/, '');
      const price = Number(t.c);
      latest.set(symbol, { price, prev: latest.get(symbol)?.price ?? price, open24h: Number(t.o), high24h: Number(t.h), low24h: Number(t.l) });
      flush ??= window.setTimeout(() => {
        flush = undefined;
        setTickers(new Map(latest));
      }, FLUSH_MS);
    };

    const connect = () => {
      ws = new WebSocket(STREAM_URL + key.split(',').map((s) => `${s.toLowerCase()}usdt@miniTicker`).join('/'));
      ws.onopen = () => setLive(true);
      ws.onmessage = (e) => {
        try {
          onTicker((JSON.parse(e.data as string) as { data: MiniTicker }).data);
        } catch {
          // A malformed frame: wait for the next one.
        }
      };
      ws.onclose = () => {
        setLive(false);
        if (!disposed) retry = window.setTimeout(connect, RECONNECT_MS);
      };
    };
    connect();

    return () => {
      disposed = true;
      window.clearTimeout(flush);
      window.clearTimeout(retry);
      ws?.close();
    };
  }, [key]);

  return { tickers, live };
}
