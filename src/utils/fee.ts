import { ParkingSpot } from '../types/parking';

/** 官方沒有提供費率或時段時一律這樣顯示，不可自行填入金額 */
export const FEE_NOT_PROVIDED = '官方未提供，請依現場公告';

export function formatTaiwanTime(value: string): string {
  // 臺北市路段時間沒有時區標記，皆為臺灣時間
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/.test(value);
  const date = new Date(hasZone ? value : `${value}+08:00`);
  return isNaN(date.getTime())
    ? ''
    : date.toLocaleString('zh-TW', {
        timeZone: 'Asia/Taipei', hour12: false,
        year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
      });
}

/** 費率的來源與時間；timeLabel 用來區分「官方資料時間」與「本站抓取時間」 */
export function buildFeeNote(source: string, timeLabel: '資料時間' | '抓取時間', time: string): string {
  const text = formatTaiwanTime(time);
  return text ? `${source}，${timeLabel} ${text}` : source;
}

const FEE_QUESTION = /費|多少錢|幾元|幾塊|要錢|價格|價錢|貴/;
export const asksFee = (text: string) => FEE_QUESTION.test(text);

/** 加在客服回答後面的來源說明；同一來源只列一次 */
const NOTE_PREFIX = '\n\n📋 費率來源：';
export function feeFootnote(spots: ParkingSpot[]): string {
  const notes = [...new Set(spots.map((s) => s.feeNote).filter(Boolean))].slice(0, 2);
  return notes.length > 0 ? `${NOTE_PREFIX}${notes.join('；')}。實際以現場公告為準。` : '';
}
export const stripFeeFootnote = (text: string) => text.split(NOTE_PREFIX)[0];
