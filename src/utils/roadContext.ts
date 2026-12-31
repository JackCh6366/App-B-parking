import { ParkingSpot } from '../types/parking';
import { asksFee, feeFootnote } from './fee';
import { availableCount, isGeneral, isOffstreet, totalCount } from './availability';

const CN_DIGITS = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
const MAX_LINES = 20;
const MAX_LINES_WITH_FEE = 8; // 費率文字較長，避免超過伺服器的長度上限
const MAX_FEE_CHARS = 160;

/** 統一台/臺、全形空白與「1段 → 一段」，讓使用者輸入與官方路名能互相比對 */
function normalize(text: string): string {
  return text
    .replace(/臺/g, '台')
    .replace(/\s+/g, '')
    .replace(/(10|[1-9])段/g, (_, d) => `${CN_DIGITS[Number(d)]}段`);
}

/** 去除官方路名前的內部代碼，例如「3127MDN(04543) 明道國小…」 */
const spotName = (spot: ParkingSpot) => normalize(spot.roadName.replace(/^約\s*/, '').replace(/^[0-9A-Z]+\(\d+\)\s*/, ''));

const FILLER = /停車費|費率|收費|費用|多少錢|每小時|一小時|怎麼算|怎麼收|怎麼計算|幾元|幾塊|要錢|價格|價錢|費|錢|請問|現在|目前|附近|周邊|旁邊|有沒有|是否|多少|還有|還剩|剩餘|剩下|幾個|幾格|空位|空車位|停車位|停車格|車位|車格|停車場|停車|路邊|可以停|可停|能停|位子|位置|哪裡|哪邊|嗎|呢|的|有|在|[?？!！,，。、\s]/g;

/** 取出「○○路」「○○路三段」等主要路名 */
function mainRoads(name: string): string[] {
  const m = name.match(/^([\u4e00-\u9fff\d]+?(?:大道|路|街))([一二三四五六七八九十]段)?/);
  if (!m) return [];
  return m[2] ? [m[1], m[1] + m[2]] : [m[1]];
}

function describe(spot: ParkingSpot, withFee: boolean): string {
  const avail = availableCount(spot);
  const total = totalCount(spot);
  const state = avail === null ? '無即時資料' : `空位 ${avail} 格`;
  const estimate = spot.sensorDetail?.dataSource === 'estimate' ? '，官方概估' : '';
  // 臺北市部分路段只有少數車格有感測器，需註明涵蓋範圍，避免把沒回報的格子當成有車
  const sensors = spot.sensorDetail?.totalSensors;
  const coverage = avail !== null && sensors && total && sensors < total ? `，僅 ${sensors} 格有回報` : '';
  const type = isOffstreet(spot) || spot.typeLabel === '一般車格' ? '' : `，${spot.typeLabel}`;
  const fee = withFee ? `；費率：${spot.feeInfo.slice(0, MAX_FEE_CHARS)}；收費時段：${spot.payTime}` : '';
  return `- ${spot.roadName}：${state}${total ? `／共 ${total} 格` : ''}${coverage}${estimate}${type}${fee}`;
}

function section(title: string, spots: ParkingSpot[], used: ParkingSpot[], withFee: boolean): string {
  if (spots.length === 0) return `${title}：查無資料`;
  const known = spots.map(availableCount).filter((n): n is number => n !== null);
  const summary = known.length > 0
    ? `合計空位 ${known.reduce((a, b) => a + b, 0)} 格（${known.length} 處有即時資料，${spots.length - known.length} 處無即時資料）`
    : '皆無即時資料，無法得知空位數';
  const limit = withFee ? MAX_LINES_WITH_FEE : MAX_LINES;
  const shown = [...spots]
    .sort((a, b) => (availableCount(b) ?? -1) - (availableCount(a) ?? -1))
    .slice(0, limit);
  used.push(...shown);
  const lines = shown.map((s) => describe(s, withFee));
  const more = spots.length > limit ? `\n- （其餘 ${spots.length - limit} 處省略）` : '';
  return `${title}：${summary}\n${lines.join('\n')}${more}`;
}

function lookup(question: string, spots: ParkingSpot[], used: ParkingSpot[], withFee: boolean): string | null {
  const q = normalize(question);
  const names = new Set<string>();
  spots.forEach((s) => {
    mainRoads(spotName(s)).forEach((r) => names.add(r));
  });

  // 取問句中出現的路名，只保留最長的（避免「忠孝東路」蓋過「忠孝東路四段」）
  const hits = [...names].filter((n) => n.length >= 2 && q.includes(n));
  const roads = hits.filter((n) => !hits.some((o) => o !== n && o.includes(n)));

  if (roads.length > 0) {
    return roads.slice(0, 3).map((road) => {
      const lane = q.slice(q.indexOf(road) + road.length).match(/^(\d+巷(?:\d+弄)?)/)?.[1] ?? '';
      const target = road + lane;
      const roadside = spots.filter((s) => !isOffstreet(s) && spotName(s).startsWith(target));
      const lots = lane ? [] : spots.filter((s) => {
        if (!isOffstreet(s)) return false;
        const address = normalize(String(s.rawSourceData?.address ?? ''));
        return address.includes(road) || spotName(s).includes(road);
      });
      const parts = [`【${target}】`, section('路邊一般車格', roadside.filter(isGeneral), used, withFee)];
      const special = roadside.filter((spot) => !isGeneral(spot));
      if (special.length > 0) parts.push(section('專用車格（一般小型車不可停）', special, used, withFee));
      if (lots.length > 0) parts.push(section('同路名的路外停車場', lots, used, withFee));
      return parts.join('\n');
    }).join('\n\n');
  }

  // 沒有路名時，用地標或停車場名稱比對，例如「大巨蛋有位子嗎」
  for (const word of q.replace(FILLER, ' ').split(' ').filter((w) => w.length >= 2)) {
    const matched = spots.filter((s) => spotName(s).includes(word));
    if (matched.length === 0 || matched.length > 40) continue;
    const parts = [`【名稱含「${word}」】`];
    const roadside = matched.filter((s) => !isOffstreet(s) && isGeneral(s));
    const lots = matched.filter(isOffstreet);
    if (roadside.length > 0) parts.push(section('路邊一般車格', roadside, used, withFee));
    if (lots.length > 0) parts.push(section('路外停車場', lots, used, withFee));
    if (parts.length > 1) return parts.join('\n');
  }

  const asked = q.match(/[\u4e00-\u9fff]{1,4}(?:大道|路|街)(?!邊|外|段|名|線)/)?.[0];
  return asked ? `使用者可能在詢問「${asked}」，但目前城市的資料中查無此路名。` : null;
}

/**
 * 依使用者問題比對路名，整理成給 AI 的即時路段資料。
 * 必須傳入未篩選的 spots，否則「已滿」與「無即時資料」的路段會被誤判為不存在。
 * 最新問題沒提到路名時（例如追問「那收費呢」），沿用前一則問題的路名。
 * 問到費用時一併附上費率，footnote 為費率來源與時間，由程式固定加在回答後面。
 */
export function buildRoadContext(userMessages: string[], spots: ParkingSpot[]): { text: string; footnote: string } {
  const withFee = asksFee(userMessages[userMessages.length - 1] ?? '');
  for (const message of userMessages.slice(-2).reverse()) {
    const used: ParkingSpot[] = [];
    const text = lookup(message, spots, used, withFee);
    if (text) return { text, footnote: withFee ? feeFootnote(used) : '' };
  }
  return { text: '', footnote: '' };
}
