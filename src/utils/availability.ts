import { ParkingSpot } from '../types/parking';

/** 路外停車場只有整場剩餘數，路邊則是逐格或路段統計 */
export const isOffstreet = (spot: ParkingSpot) => spot.typeLabel === '路外停車場';

/** 一般小型車可停；身障、卸貨、大型車、機車等專用格不可算進一般空位 */
export const isGeneral = (spot: ParkingSpot) => spot.type === 'general';

/** 空位數；沒有即時資料時回傳 null，不可當成 0 */
export function availableCount(spot: ParkingSpot): number | null {
  if (spot.sensorDetail) {
    if (spot.sensorDetail.dataSource === 'none' || spot.status === 'unknown' || spot.status === 'maintenance') return null;
    return spot.sensorDetail.emptyCount ?? null;
  }
  const raw = parseInt(spot.rawSourceData?.availablecar, 10);
  return isNaN(raw) || raw < 0 ? null : raw;
}

export function totalCount(spot: ParkingSpot): number | null {
  const total = spot.sensorDetail?.totalSpaces ?? parseInt(spot.rawSourceData?.totalcar, 10);
  return total && total > 0 ? total : null;
}

/** 有車格數；來源沒有逐格狀態時以總數扣除空位推算 */
export function occupiedCount(spot: ParkingSpot): number | null {
  const avail = availableCount(spot);
  if (avail === null) return null;
  if (spot.sensorDetail?.occupiedCount !== undefined) return spot.sensorDetail.occupiedCount;
  const total = totalCount(spot);
  return total === null ? null : Math.max(total - avail, 0);
}

export function sumBy(spots: ParkingSpot[], count: (spot: ParkingSpot) => number | null | undefined): number {
  return spots.reduce((sum, spot) => sum + (count(spot) ?? 0), 0);
}
