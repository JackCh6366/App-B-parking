import { ParkingSpot } from '../types/parking';

const CN_DIGITS = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
const MAX_LINES = 20;

/** 統一台/臺、全形空白與「1段 → 一段」，讓使用者輸入與官方路名能互相比對 */
function normalize(text: string): string {
  return text
    .replace(/臺/g, '台')
    .replace(/\s+/g, '')
    .replace(/(10|[1-9])段/g, (_, d) => `${CN_DIGITS[Number(d)]}段`);
}

/** 取出「○○路」「○○路三段」等主要路名 */
function mainRoads(name: string): string[] {
  const m = name.match(/^(?:約)?([\u4e00-\u9fff]+?(?:大道|路|街))([一二三四五六七八九十]段)?/);
  if (!m) return [];
  return m[2] ? [m[1], m[1] + m[2]] : [m[1]];
}

/** 空位數；沒有即時資料時回傳 null，不可當成 0 */
function availableCount(spot: ParkingSpot): number | null {
  if (spot.sensorDetail) {
    if (spot.sensorDetail.dataSource === 'none' || spot.status === 'unknown') return null;
    return spot.sensorDetail.emptyCount ?? null;
  }
  const raw = parseInt(spot.rawSourceData?.availablecar, 10);
  return isNaN(raw) || raw < 0 ? null : raw;
}

function totalCount(spot: ParkingSpot): number | null {
  const total = spot.sensorDetail?.totalSpaces ?? parseInt(spot.rawSourceData?.totalcar, 10);
  return total && total > 0 ? total : null;
}

const isOffstreet = (spot: ParkingSpot) => spot.typeLabel === '路外停車場';

function describe(spot: ParkingSpot): string {
  const avail = availableCount(spot);
  const total = totalCount(spot);
  const state = avail === null ? '無即時資料' : `空位 ${avail} 格`;
  const estimate = spot.sensorDetail?.dataSource === 'estimate' ? '，官方概估' : '';
  // 臺北市部分路段只有少數車格有感測器，需註明涵蓋範圍，避免把沒回報的格子當成有車
  const sensors = spot.sensorDetail?.totalSensors;
  const coverage = avail !== null && sensors && total && sensors < total ? `，僅 ${sensors} 格有回報` : '';
  const type = isOffstreet(spot) || spot.typeLabel === '一般車格' ? '' : `，${spot.typeLabel}`;
  return `- ${spot.roadName}：${state}${total ? `／共 ${total} 格` : ''}${coverage}${estimate}${type}`;
}

function section(title: string, spots: ParkingSpot[]): string {
  if (spots.length === 0) return `${title}：查無資料`;
  const known = spots.map(availableCount).filter((n): n is number => n !== null);
  const summary = known.length > 0
    ? `合計空位 ${known.reduce((a, b) => a + b, 0)} 格（${known.length} 處有即時資料，${spots.length - known.length} 處無即時資料）`
    : '皆無即時資料，無法得知空位數';
  const lines = [...spots]
    .sort((a, b) => (availableCount(b) ?? -1) - (availableCount(a) ?? -1))
    .slice(0, MAX_LINES)
    .map(describe);
  const more = spots.length > MAX_LINES ? `\n- （其餘 ${spots.length - MAX_LINES} 處省略）` : '';
  return `${title}：${summary}\n${lines.join('\n')}${more}`;
}

function lookup(question: string, spots: ParkingSpot[]): string | null {
  const q = normalize(question);
  const names = new Set<string>();
  spots.forEach((s) => {
    mainRoads(normalize(s.roadName)).forEach((r) => names.add(r));
  });

  // 取問句中出現的路名，只保留最長的（避免「忠孝東路」蓋過「忠孝東路四段」）
  const hits = [...names].filter((n) => n.length >= 2 && q.includes(n));
  const roads = hits.filter((n) => !hits.some((o) => o !== n && o.includes(n)));

  if (roads.length > 0) {
    return roads.slice(0, 3).map((road) => {
      const lane = q.slice(q.indexOf(road) + road.length).match(/^(\d+巷(?:\d+弄)?)/)?.[1] ?? '';
      const target = road + lane;
      const roadside = spots.filter((s) => !isOffstreet(s) && normalize(s.roadName).replace(/^約/, '').startsWith(target));
      const lots = lane ? [] : spots.filter((s) => {
        if (!isOffstreet(s)) return false;
        const address = normalize(String(s.rawSourceData?.address ?? ''));
        return address.includes(road) || normalize(s.roadName).includes(road);
      });
      const parts = [`【${target}】`, section('路邊停車', roadside)];
      if (lots.length > 0) {
        // 路外停車場的即時來源尚待確認是否仍在更新，先只提供名稱與總格數
        const list = lots.slice(0, 5).map((s) => `${s.roadName}${totalCount(s) ? `（共 ${totalCount(s)} 格）` : ''}`);
        parts.push(`附近路外停車場（空位請以現場為準）：${list.join('、')}`);
      }
      return parts.join('\n');
    }).join('\n\n');
  }

  const asked = q.match(/[\u4e00-\u9fff]{1,4}(?:大道|路|街)(?!邊|外|段|名|線)/)?.[0];
  return asked ? `使用者可能在詢問「${asked}」，但目前城市的資料中查無此路名。` : null;
}

/**
 * 依使用者問題比對路名，整理成給 AI 的即時路段資料。
 * 必須傳入未篩選的 spots，否則「已滿」與「無即時資料」的路段會被誤判為不存在。
 * 最新問題沒提到路名時（例如追問「那收費呢」），沿用前一則問題的路名。
 */
export function buildRoadContext(userMessages: string[], spots: ParkingSpot[]): string {
  for (const message of userMessages.slice(-2).reverse()) {
    const found = lookup(message, spots);
    if (found) return found;
  }
  return '';
}
