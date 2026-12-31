import { XMLParser } from 'fast-xml-parser';

const CACHE_KEY = 'taipei-v4'; // 資料來源改版時需更換，避免讀到舊格式快取
const CACHE_TTL_MS = 60000; // 60 秒：視為新鮮
const STALE_SERVE_MS = 300000; // 5 分鐘內：過期但仍可先頂著用

const TAIPEI_ROAD_XML_URL = 'https://tcgbusfs.blob.core.windows.net/blobtcmsv/TCMSV_roadquery.xml';
// 以下兩份資料的 JSON 版自 2026 年 10 月起停止更新，必須使用 XML 版
const TAIPEI_PARK_DESC_URL = 'https://tcgbusfs.blob.core.windows.net/blobtcmsv/TCMSV_alldesc.xml';
const TAIPEI_PARK_AVAIL_URL = 'https://tcgbusfs.blob.core.windows.net/blobtcmsv/TCMSV_allavailable.xml';
const PARK_AVAIL_MAX_AGE_MS = 30 * 60 * 1000; // 超過 30 分鐘未更新就不採用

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

function isWithinStale(envelope: CacheEnvelope<unknown> | null, staleMs: number): boolean {
  if (!envelope) return false;
  return Date.now() - envelope.timestamp < staleMs;
}

// TWD97 (TM2 121) 轉 WGS84 座標公式
function twd97ToWgs84(xStr: any, yStr: any): { lat: number; lng: number } | null {
  const x = parseFloat(xStr);
  const y = parseFloat(yStr);
  if (isNaN(x) || isNaN(y) || x <= 0 || y <= 0) return null;

  const a = 6378137.0;
  const b = 6356752.3142451;
  const long0 = (121 * Math.PI) / 180;
  const k0 = 0.9999;
  const dx = 250000;

  const e = Math.sqrt(1 - (b * b) / (a * a));
  const e2 = (a * a - b * b) / (b * b);

  const xOffset = x - dx;
  const M = y / k0;
  const mu = M / (a * (1 - Math.pow(e, 2) / 4 - (3 * Math.pow(e, 4)) / 64 - (5 * Math.pow(e, 6)) / 256));

  const e1 = (1 - Math.sqrt(1 - Math.pow(e, 2))) / (1 + Math.sqrt(1 - Math.pow(e, 2)));

  const phi1 =
    mu +
    ((3 * e1) / 2 - (27 * Math.pow(e1, 3)) / 32) * Math.sin(2 * mu) +
    ((21 * Math.pow(e1, 2)) / 16 - (55 * Math.pow(e1, 4)) / 32) * Math.sin(4 * mu) +
    ((151 * Math.pow(e1, 3)) / 96) * Math.sin(6 * mu);

  const N1 = a / Math.sqrt(1 - Math.pow(e, 2) * Math.pow(Math.sin(phi1), 2));
  const T1 = Math.pow(Math.tan(phi1), 2);
  const C1 = e2 * Math.pow(Math.cos(phi1), 2);
  const R1 = (a * (1 - Math.pow(e, 2))) / Math.pow(1 - Math.pow(e, 2) * Math.pow(Math.sin(phi1), 2), 1.5);
  const D = xOffset / (N1 * k0);

  let lat =
    phi1 -
    ((N1 * Math.tan(phi1)) / R1) *
      (Math.pow(D, 2) / 2 -
        (5 + 3 * T1 + 10 * C1 - 4 * Math.pow(C1, 2) - 9 * e2) * (Math.pow(D, 4) / 24) +
        (61 + 90 * T1 + 298 * C1 + 45 * Math.pow(T1, 2) - 252 * e2 - 3 * Math.pow(C1, 2)) * (Math.pow(D, 6) / 720));

  let lng =
    long0 +
    (D -
      (1 + 2 * T1 + C1) * (Math.pow(D, 3) / 6) +
      (5 - 2 * C1 + 28 * T1 - 3 * Math.pow(C1, 2) + 8 * e2 + 24 * Math.pow(T1, 2)) * (Math.pow(D, 5) / 120)) /
      Math.cos(phi1);

  lat = (lat * 180) / Math.PI;
  lng = (lng * 180) / Math.PI;

  return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
}

// 解析路邊 XML
function parseRoadXml(xmlText: string): any[] {
  const parser = new XMLParser({
    ignoreAttributes: true,
    trimValues: true,
  });

  try {
    const parsedObj = parser.parse(xmlText);
    const roadQuery = parsedObj?.DATA || parsedObj?.TCMSV?.roadquery || parsedObj?.roadquery || parsedObj;
    let roadList = roadQuery?.ROAD || roadQuery?.road || [];

    if (!Array.isArray(roadList)) {
      roadList = [roadList];
    }

    return roadList.map((item: any) => ({
      dataType: 'roadside',
      roadSegID: String(item?.roadSegID || item?.roadSegId || ''),
      roadSegName: String(item?.roadSegName || ''),
      roadSegAvail: String(item?.roadSegAvail ?? '-99'),
      roadSegTotalValue: String(item?.roadSegTotalValue || item?.roadSegTotal || '0'),
      roadSegCarType: String(item?.roadSegCarType || '1'),
      roadSegFee: String(item?.roadSegFee || ''),
      roadSegtimeStart: String(item?.roadSegtimeStart || item?.roadSegTmStart || ''),
      roadSegtimeEnd: String(item?.roadSegtimeEnd || item?.roadSegTmEnd || ''),
      roadSegUpdatetime: String(item?.roadSegUpdatetime || item?.roadSegUpdateTm || ''),
      cellStatusList: item?.cellStatusList || null,
    }));
  } catch (e) {
    console.error('Failed to parse road XML:', e);
    return [];
  }
}

interface ParkDescription {
  updatedAt: string; // ISO 時間；無法判讀時為空字串
  parks: any[];
}

interface ParkAvailability {
  updatedAt: string | null; // ISO 時間；無法判讀時為 null
  parks: any[];
}

/** 在解析後的 XML 物件中尋找指定名稱的節點（不限層級） */
function findNode(node: any, name: string): any {
  if (!node || typeof node !== 'object' || Array.isArray(node)) return undefined;
  if (node[name] !== undefined) return node[name];
  for (const value of Object.values(node)) {
    const found = findNode(value, name);
    if (found !== undefined) return found;
  }
  return undefined;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * 解析來源時間，格式如「Wed Dec 30 12:50:00 CST 2026」。
 * CST 在此指臺灣時間 (UTC+8)，不可交給 Date.parse（會當成美國中部時間）。
 */
function parseTaipeiTime(value: unknown): Date | null {
  const m = String(value ?? '').match(/([A-Z][a-z]{2}) (\d{1,2}) (\d{1,2}):(\d{2}):(\d{2}) \w+ (\d{4})/);
  const month = m ? MONTHS.indexOf(m[1]) : -1;
  if (!m || month < 0) return null;
  return new Date(Date.UTC(+m[6], month, +m[2], +m[3] - 8, +m[4], +m[5]));
}

/** 解析路外停車場 XML；欄位為全大寫，轉小寫以統一欄位名 */
function parseParkNodes(xmlText: string): { parks: any[]; updated: Date | null } {
  const parsed = new XMLParser({
    ignoreAttributes: true,
    trimValues: true,
    parseTagValue: false,
    transformTagName: (tag) => tag.toLowerCase(),
  }).parse(xmlText);
  const node = findNode(parsed, 'park');
  return {
    parks: Array.isArray(node) ? node : node ? [node] : [],
    updated: parseTaipeiTime(findNode(parsed, 'updatetime')),
  };
}

/** 解析停車場基本資料 (名稱、費率、總格數) */
function parseParkDescXml(xmlText: string): ParkDescription {
  try {
    const { parks, updated } = parseParkNodes(xmlText);
    if (parks.length === 0) console.warn('Taipei park description XML has no park nodes');
    return { updatedAt: updated?.toISOString() ?? '', parks };
  } catch (e) {
    console.error('Failed to parse park description XML:', e);
    return { updatedAt: '', parks: [] };
  }
}

/** 解析路外停車場剩餘車位 XML；資料過舊時回傳空清單，不以舊數字充當即時空位 */
function parseParkAvailXml(xmlText: string): ParkAvailability {
  try {
    const { parks, updated } = parseParkNodes(xmlText);
    if (parks.length === 0) {
      console.warn('Taipei park availability XML has no park nodes');
      return { updatedAt: null, parks: [] };
    }
    if (!updated || Date.now() - updated.getTime() > PARK_AVAIL_MAX_AGE_MS) {
      console.warn(`Taipei park availability is stale or undated: ${updated?.toISOString() ?? 'unknown'}`);
      return { updatedAt: updated?.toISOString() ?? null, parks: [] };
    }
    return { updatedAt: updated.toISOString(), parks };
  } catch (e) {
    console.error('Failed to parse park availability XML:', e);
    return { updatedAt: null, parks: [] };
  }
}

// 合併停車場基本資料與剩餘車位
function mergeParks(desc: ParkDescription, avail: ParkAvailability): any[] {
  const descList = desc.parks;
  const availList = avail.parks;

  const availMap = new Map<string, any>();
  if (Array.isArray(availList)) {
    for (const item of availList) {
      if (item?.id) {
        availMap.set(String(item.id), item);
      }
    }
  }

  const combinedParks: any[] = [];

  for (const park of descList) {
    if (!park || !park.id) continue;
    const parkId = String(park.id);
    const availItem = availMap.get(parkId);

    let lat: number | null = null;
    let lng: number | null = null;

    // 只有一個入口時 XML 會解析成物件，多個時為陣列
    const entrance = [park.entrancecoord?.entrancecoordinfo].flat()[0];
    if (entrance) {
      const x = parseFloat(entrance.xcod);
      const y = parseFloat(entrance.ycod);
      if (!isNaN(x) && !isNaN(y) && x > 0 && y > 0) {
        lat = x;
        lng = y;
      }
    }

    if (lat === null || lng === null) {
      const conv = twd97ToWgs84(park.tw97x, park.tw97y);
      if (conv) {
        lat = conv.lat;
        lng = conv.lng;
      }
    }

    combinedParks.push({
      dataType: 'offstreet',
      id: parkId,
      name: String(park.name || '臺北市路外停車場'),
      area: String(park.area || ''),
      address: String(park.address || ''),
      lat,
      lng,
      payex: String(park.payex || ''),
      serviceTime: String(park.servicetime || ''),
      totalcar: parseInt(park.totalcar, 10) || 0,
      totalmotor: parseInt(park.totalmotor, 10) || 0,
      availablecar: availItem ? (parseInt(availItem.availablecar, 10) ?? -99) : -99,
      availablemotor: availItem ? (parseInt(availItem.availablemotor, 10) ?? -99) : -99,
      availablebus: availItem ? (parseInt(availItem.availablebus, 10) ?? -99) : -99,
      availablehandicap: availItem ? (parseInt(availItem.availablehandicap, 10) ?? -99) : -99,
      availablepregnancy: availItem ? (parseInt(availItem.availablepregnancy, 10) ?? -99) : -99,
      updateTime: avail.updatedAt || '',
      descTime: desc.updatedAt, // 費率與總格數的資料時間
    });
  }

  return combinedParks;
}

async function fetchFreshData(): Promise<any[]> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const [roadRes, parkDescRes, parkAvailRes] = await Promise.all([
      fetch(TAIPEI_ROAD_XML_URL, { signal: controller.signal }),
      fetch(TAIPEI_PARK_DESC_URL, { signal: controller.signal }),
      fetch(TAIPEI_PARK_AVAIL_URL, { signal: controller.signal }),
    ]);

    clearTimeout(timeoutId);

    let roadData: any[] = [];
    if (roadRes.ok) {
      const xmlText = await roadRes.text();
      roadData = parseRoadXml(xmlText);
    } else {
      console.warn(`Taipei Road XML fetch warning status: ${roadRes.status}`);
    }

    let parkData: any[] = [];
    if (parkDescRes.ok) {
      const desc = parseParkDescXml(await parkDescRes.text());
      if (!parkAvailRes.ok) console.warn(`Taipei Park Avail XML fetch warning status: ${parkAvailRes.status}`);
      const avail = parkAvailRes.ok
        ? parseParkAvailXml(await parkAvailRes.text())
        : { updatedAt: null, parks: [] };
      parkData = mergeParks(desc, avail);
    } else {
      console.warn(`Taipei Park Desc XML fetch warning status: ${parkDescRes.status}`);
    }

    return [...roadData, ...parkData];
  } catch (err: any) {
    clearTimeout(timeoutId);
    console.error('Taipei Open Data Fetch Error:', err?.message || err);
    return [];
  }
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const cached = await getCachedData<any[]>(CACHE_KEY);

  // 1. 快取新鮮（60秒內）：直接回傳
  if (isFresh(cached, CACHE_TTL_MS)) {
    res.setHeader('X-Cache', 'HIT');
    res.setHeader('X-Fetched-At', new Date(cached!.timestamp).toISOString());
    return res.status(200).json(cached!.data);
  }

  // 2. 快取過期但仍在 stale 容忍範圍（5分鐘內）：同步刷新，失敗則降級回傳舊資料
  if (isWithinStale(cached, STALE_SERVE_MS)) {
    const freshData = await fetchFreshData();
    if (freshData.length > 0) {
      await setCachedData(CACHE_KEY, freshData);
      res.setHeader('X-Cache', 'REFRESHED');
      res.setHeader('X-Fetched-At', new Date().toISOString());
      return res.status(200).json(freshData);
    }
    res.setHeader('X-Cache', 'STALE-FALLBACK');
    res.setHeader('X-Fetched-At', new Date(cached!.timestamp).toISOString());
    return res.status(200).json(cached!.data);
  }

  // 3. 完全沒有可用快取：同步拉取全新資料
  const freshData = await fetchFreshData();

  if (freshData.length === 0) {
    if (cached) {
      res.setHeader('X-Cache', 'STALE-ERROR');
      res.setHeader('X-Fetched-At', new Date(cached!.timestamp).toISOString());
      return res.status(200).json(cached.data);
    }
    return res.status(502).json({ error: '無法取得臺北市即時車位資料，請 5 分鐘後再試' });
  }

  await setCachedData(CACHE_KEY, freshData);
  res.setHeader('X-Cache', 'MISS');
  res.setHeader('X-Fetched-At', new Date().toISOString());
  return res.status(200).json(freshData);
}
