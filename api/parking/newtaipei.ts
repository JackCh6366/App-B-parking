const CACHE_KEY = 'newtaipei-v2'; // v2：只存完整資料
const CACHE_TTL_MS = 300000; // 5分鐘：視為新鮮
const STALE_SERVE_MS = 1800000; // 官方資料不完整時，30分鐘內的完整資料仍可頂著用

const NTP_BASE_URL = 'https://data.ntpc.gov.tw/api/datasets/54A507C4-C038-41B5-BF60-BBECB9D052C6/json';
const PAGE_SIZE = 2000;
const MAX_PAGES = 20;
const PER_PAGE_TIMEOUT_MS = 8000; // 每頁8秒逾時
// 官方每 2 分鐘會清空並重填整份資料，期間約 30 秒只有部分筆數 (仍回傳 200)
const MIN_EXPECTED_ITEMS = 25000; // 正常約 3 萬筆，低於此數視為殘缺
const MIN_RATIO_TO_LAST = 0.97; // 比上一份完整資料少 3% 以上也視為殘缺
const RETRY_DELAY_MS = 7000;
const RETRY_DEADLINE_MS = 30000;
const SETTLE_CHECK_MS = 2500;

// --- 自洽式持久化快取 (Upstash Redis + 記憶體備援) ---
interface CacheEnvelope<T> {
  timestamp: number;
  data: T;
  isComplete?: boolean;
}

const memoryCacheMap = new Map<string, CacheEnvelope<any>>();
let redisClient: any = null;
let redisInitFailed = false;

async function getRedisClient(): Promise<any> {
  if (redisClient) return redisClient;
  if (redisInitFailed) return null;

  try {
    const url =
      process.env.KV_REST_API_URL ||
      process.env.UPSTASH_REDIS_REST_URL ||
      process.env.REDIS_REST_API_URL;
    const token =
      process.env.KV_REST_API_TOKEN ||
      process.env.UPSTASH_REDIS_REST_TOKEN ||
      process.env.REDIS_REST_API_TOKEN;

    if (!url || !token) {
      redisInitFailed = true;
      return null;
    }

    const upstashModule: any = await import('@upstash/redis');
    const RedisClass = upstashModule.Redis || upstashModule.default?.Redis || upstashModule.default;
    redisClient = new RedisClass({ url, token });
    return redisClient;
  } catch (err) {
    redisInitFailed = true;
    return null;
  }
}

async function getCachedData<T>(key: string): Promise<CacheEnvelope<T> | null> {
  const client = await getRedisClient();
  if (!client) {
    return memoryCacheMap.get(key) || null;
  }

  try {
    const raw = (await client.get(`parking:${key}`)) as CacheEnvelope<T> | null;
    if (!raw) return memoryCacheMap.get(key) || null;
    return raw;
  } catch (err) {
    return memoryCacheMap.get(key) || null;
  }
}

async function setCachedData<T>(
  key: string,
  data: T,
  isComplete: boolean = true,
  expireSeconds: number = 1800
): Promise<boolean> {
  const envelope: CacheEnvelope<T> = { timestamp: Date.now(), data, isComplete };
  memoryCacheMap.set(key, envelope);

  const client = await getRedisClient();
  if (!client) return true;

  try {
    await client.set(`parking:${key}`, envelope, { ex: expireSeconds });
    return true;
  } catch (err) {
    return true;
  }
}

function isFresh(envelope: CacheEnvelope<unknown> | null, ttlMs: number): boolean {
  if (!envelope) return false;
  return Date.now() - envelope.timestamp < ttlMs;
}

interface NewTaipeiResult {
  data: any[];
  isComplete: boolean;
}

/** 單頁抓取；失敗時回傳 null，與「這頁沒有資料」([]) 區分 */
async function fetchPage(page: number, size: number = PAGE_SIZE): Promise<any[] | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), PER_PAGE_TIMEOUT_MS);
  try {
    const response = await fetch(`${NTP_BASE_URL}?page=${page}&size=${size}`, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) JackParkingHelper/1.0',
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      console.error(`NewTaipei page ${page} HTTP error: ${response.status}`);
      return null;
    }
    const json = await response.json();
    return Array.isArray(json) ? json : json?.result?.records || json?.result || [];
  } catch (err: any) {
    console.error(`NewTaipei page ${page} error:`, err?.name === 'AbortError' ? 'timeout' : err?.message || err);
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function fetchAllPages(minItems: number): Promise<NewTaipeiResult> {
  const pages = await Promise.all(Array.from({ length: MAX_PAGES }, (_, page) => fetchPage(page)));
  const data = pages.flatMap(page => page ?? []);
  let isComplete = pages.every(page => page !== null) && data.length >= minItems;
  if (isComplete) {
    // 再看最後一筆之後是否又長出新資料；有的話代表官方仍在重填
    await new Promise(resolve => setTimeout(resolve, SETTLE_CHECK_MS));
    const next = await fetchPage(data.length, 1);
    isComplete = next !== null && next.length === 0;
  }
  if (!isComplete) {
    const failed = pages.filter(page => page === null).length;
    console.error(`NewTaipei incomplete: ${data.length} items, ${failed} failed pages`);
  }
  return { data, isComplete };
}

function sendData(res: any, cacheState: string, timestamp: number, data: any[]) {
  res.setHeader('X-Cache', cacheState);
  res.setHeader('X-Fetched-At', new Date(timestamp).toISOString());
  res.setHeader('X-Cache-Items', String(data.length));
  return res.status(200).json(data);
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  // 快取只存完整資料
  const cached = await getCachedData<any[]>(CACHE_KEY);
  if (isFresh(cached, CACHE_TTL_MS)) {
    return sendData(res, 'HIT', cached!.timestamp, cached!.data);
  }

  const usableStale = isFresh(cached, STALE_SERVE_MS);
  const minItems = Math.max(MIN_EXPECTED_ITEMS, usableStale ? Math.floor(cached!.data.length * MIN_RATIO_TO_LAST) : 0);
  const startedAt = Date.now();
  let result = await fetchAllPages(minItems);
  // 有上一份完整資料時直接沿用，不讓使用者等；沒有時才等官方重填完成
  while (!result.isComplete && !usableStale && Date.now() - startedAt < RETRY_DEADLINE_MS) {
    await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS));
    result = await fetchAllPages(minItems);
  }

  if (result.isComplete) {
    await setCachedData(CACHE_KEY, result.data, true);
    return sendData(res, cached ? 'REFRESHED' : 'MISS', Date.now(), result.data);
  }

  // 抓不完整時不可顯示殘缺數字：改用上一份完整資料 (畫面會顯示當時的抓取時間)
  if (usableStale) {
    return sendData(res, 'STALE-FALLBACK', cached!.timestamp, cached!.data);
  }
  return res.status(502).json({ error: '新北市官方資料暫時不完整，請稍後再試' });
}
