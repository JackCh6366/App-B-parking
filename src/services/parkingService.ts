import { FEE_NOT_PROVIDED, buildFeeNote } from '../utils/fee';
import { City, ParkingSpot, SpotStatus, SpotType } from '../types/parking';
import { CITIES, CITIES_LIST, NEW_TAIPEI_DISTRICTS, TAICHUNG_DISTRICTS, TAIPEI_DISTRICTS } from '../config/cities.config';
import { TAICHUNG_SECTION_DISTRICT_MAP } from '../config/taichungDistrictsMap';
import { TAICHUNG_SECTION_MAP } from '../config/taichungSectionMap';

export { CITIES, CITIES_LIST, NEW_TAIPEI_DISTRICTS, TAICHUNG_DISTRICTS, TAIPEI_DISTRICTS };

const TAIPEI_DISTRICT_CENTERS: Record<string, [number, number]> = {
  '中正區': [25.0324, 121.5190],
  '大安區': [25.0264, 121.5434],
  '信義區': [25.0330, 121.5654],
  '中山區': [25.0685, 121.5332],
  '松山區': [25.0599, 121.5574],
  '大同區': [25.0628, 121.5126],
  '萬華區': [25.0354, 121.4997],
  '文山區': [24.9892, 121.5701],
  '南港區': [25.0553, 121.6171],
  '內湖區': [25.0830, 121.5868],
  '士林區': [25.0928, 121.5245],
  '北投區': [25.1321, 121.4987],
};

const TAIPEI_KEYWORD_MAP: Record<string, string> = {
  // 士林區
  '前港': '士林區', '後港': '士林區', '社子': '士林區', '劍潭': '士林區', '基河': '士林區',
  '天母': '士林區', '至善': '士林區', '德行': '士林區', '忠誠': '士林區', '通河': '士林區',
  '芝山': '士林區', '福港': '士林區', '大南': '士林區', '文林': '士林區', '大興': '士林區',
  '承德路四段': '士林區', '承德路五段': '士林區', '延平北路五段': '士林區', '延平北路六段': '士林區',
  '延平北路七段': '士林區', '延平北路八段': '士林區', '延平北路九段': '士林區', '中正路': '士林區',

  // 中山區
  '中山北路一段': '中山區', '中山北路二段': '中山區', '中山北路三段': '中山區',
  '松江': '中山區', '林森': '中山區', '吉林': '中山區', '建國北路': '中山區',
  '新生北路': '中山區', '北安': '中山區', '明水': '中山區', '敬業': '中山區', '濱江': '中山區',

  // 大安區
  '敦化': '大安區', '仁愛路三段': '大安區', '仁愛路四段': '大安區',
  '信義路三段': '大安區', '信義路四段': '大安區', '和平東路一段': '大安區', '和平東路二段': '大安區',
  '復興南路': '大安區', '瑞安': '大安區', '建國南路': '大安區', '新生南路': '大安區', '永康': '大安區',

  // 信義區
  '市府': '信義區', '松高': '信義區', '松壽': '信義區', '松仁': '信義區', '松智': '信義區',
  '松廉': '信義區', '莊敬': '信義區', '忠孝東路四段': '大安區', '忠孝東路五段': '信義區',
  '基隆路一段': '信義區', '基隆路二段': '信義區', '吳興': '信義區', '松山路': '信義區',

  // 松山區
  '民生東路三段': '中山區', '民生東路四段': '松山區', '民生東路五段': '松山區',
  '南京東路三段': '中山區', '南京東路四段': '松山區', '南京東路五段': '松山區',
  '光復北路': '松山區', '八德路三段': '松山區', '八德路四段': '松山區',
  '三民': '松山區', '富錦': '松山區', '延壽': '松山區', '慶城': '松山區',

  // 中正區
  '重慶南路': '中正區', '愛國': '中正區', '羅斯福路一段': '中正區', '羅斯福路二段': '中正區',
  '羅斯福路三段': '中正區', '博愛': '中正區', '桃源': '中正區', '延平南路': '中正區',
  '南海': '中正區', '汀州路': '中正區', '濟南': '中正區', '青島': '中正區',

  // 大同區
  '重慶北路': '大同區', '延平北路一段': '大同區', '延平北路二段': '大同區',
  '延平北路三段': '大同區', '延平北路四段': '大同區', '承德路一段': '大同區',
  '承德路二段': '大同區', '承德路三段': '大同區', '南京西路': '大同區',
  '民生西路': '大同區', '迪化': '大同區', '太原': '大同區', '長安西路': '大同區',

  // 萬華區
  '西園': '萬華區', '和平西路': '萬華區', '廣州': '萬華區', '萬大': '萬華區',
  '康定': '萬華區', '昆明': '萬華區', '漢中': '萬華區', '中華路': '萬華區', '桂林': '萬華區',

  // 文山區
  '木柵': '文山區', '景美': '文山區', '興隆': '文山區', '指南': '文山區',
  '政大': '文山區', '辛亥路四段': '文山區', '辛亥路五段': '文山區', '辛亥路六段': '文山區',
  '羅斯福路五段': '文山區', '羅斯福路六段': '文山區', '萬芳': '文山區',

  // 內湖區
  '瑞光': '內湖區', '洲子': '內湖區', '成功路': '內湖區', '民權東路六段': '內湖區',
  '行善': '內湖區', '舊宗': '內湖區', '康寧': '內湖區', '東湖': '內湖區', '金莊': '內湖區', '環山': '內湖區',

  // 南港區
  '忠孝東路六段': '南港區', '忠孝東路七段': '南港區', '研究院': '南港區',
  '重陽路': '南港區', '三重路': '南港區', '經貿': '南港區', '園區': '南港區', '新風': '南港區',

  // 北投區
  '石牌': '北投區', '中央北路': '北投區', '光明路': '北投區', '新北投': '北投區',
  '磺港': '北投區', '大業': '北投區', '立農': '北投區', '西安街': '北投區', '東華街': '北投區', '溫泉': '北投區',
};

function extractTaipeiDistrict(roadName: string): { district: string; center: [number, number] } {
  for (const dist of Object.keys(TAIPEI_DISTRICT_CENTERS)) {
    const key = dist.replace('區', '');
    if (roadName.includes(dist) || roadName.includes(key)) {
      return { district: dist, center: TAIPEI_DISTRICT_CENTERS[dist] };
    }
  }

  // 根據擴充關鍵字詞典推導行政區
  for (const [kw, district] of Object.entries(TAIPEI_KEYWORD_MAP)) {
    if (roadName.includes(kw)) {
      return { district, center: TAIPEI_DISTRICT_CENTERS[district] || TAIPEI_DISTRICT_CENTERS['中山區'] };
    }
  }

  // 辨識不出來一律標記為「其他區」，避免靜默兜底至任何具體行政區
  return { district: '其他區', center: TAIPEI_DISTRICT_CENTERS['中山區'] };
}

const TAIPEI_FEE_SOURCE = '臺北市停車管理工程處';

function adaptTaipeiData(rawData: any[], fetchedAt = new Date().toISOString()): ParkingSpot[] {
  if (!Array.isArray(rawData)) return [];

  return rawData.map((item, index) => {
    if (item.dataType === 'offstreet') {
      // 臺北市路外停車場 (有座標)
      const avail = parseInt(item.availablecar, 10);
      const total = parseInt(item.totalcar, 10) || 0;

      let status: SpotStatus = 'empty';
      let statusCode = 0;
      if (isNaN(avail) || avail < 0) {
        status = 'maintenance';
        statusCode = 2;
      } else if (avail === 0) {
        status = 'occupied';
        statusCode = 1;
      }

      const roadName = item.name || '臺北市路外停車場';
      let district = item.area ? (item.area.endsWith('區') ? item.area : `${item.area}區`) : '';
      if (!district) {
        const extracted = extractTaipeiDistrict(item.address || roadName);
        district = extracted.district;
      }

      const availDisplay = avail >= 0 ? `${avail}` : '未定';
      const addressDesc = item.address
        ? `${item.address} (剩餘車位: ${availDisplay}/${total > 0 ? total : '未知'})`
        : `剩餘車位: ${availDisplay}/${total > 0 ? total : '未知'}`;

      return {
        id: item.id ? `TPE-PARK-${item.id}` : `TPE-PARK-${index}`,
        city: 'taipei',
        district,
        roadName,
        addressDesc,
        lat: typeof item.lat === 'number' ? item.lat : null,
        lng: typeof item.lng === 'number' ? item.lng : null,
        status,
        statusCode,
        type: 'general',
        typeLabel: '路外停車場',
        feeInfo: item.payex || FEE_NOT_PROVIDED,
        payTime: item.serviceTime || FEE_NOT_PROVIDED,
        feeNote: item.payex ? buildFeeNote(TAIPEI_FEE_SOURCE, item.descTime ? '資料時間' : '抓取時間', item.descTime || fetchedAt) : undefined,
        updatedAt: item.updateTime || fetchedAt,
        rawSourceData: item,
      };
    }

    // 臺北市路邊停車格 (無座標，lat/lng 為 null)
    const total = parseInt(item.roadSegTotalValue, 10) || 0;
    const rawAvail = parseInt(item.roadSegAvail, 10);
    const roadName = item.roadSegName || `路段 #${item.roadSegID || index}`;
    const { district } = extractTaipeiDistrict(roadName);

    // 解析 cellStatusList 節點 (若存在實體地磁感測器)
    let hasCells = false;
    // 臺北市 cellStatus：1 有車、2 空位，其餘視為感測異常（與臺中「0 空位、2 故障」不同）
    let emptyCount = 0;
    let occupiedCount = 0;
    let offlineCount = 0;
    let totalSensors = 0;

    if (item.cellStatusList && item.cellStatusList.cell) {
      const cells = Array.isArray(item.cellStatusList.cell)
        ? item.cellStatusList.cell
        : [item.cellStatusList.cell];
      if (cells.length > 0) {
        hasCells = true;
        totalSensors = cells.length;
        cells.forEach((c: any) => {
          const st = String(c.cellStatus);
          if (st === '2') emptyCount++;
          else if (st === '1') occupiedCount++;
          else offlineCount++;
        });
      }
    }

    let status: SpotStatus = 'unknown';
    let statusCode = 3;
    let addressDesc = '';
    let sensorDetail: ParkingSpot['sensorDetail'];

    if (hasCells) {
      // 1. 地磁感測器即時直算 (最高可信度)
      sensorDetail = {
        dataSource: 'geomagnetic',
        emptyCount,
        occupiedCount,
        offlineCount,
        totalSensors,
        totalSpaces: total,
      };

      if (emptyCount > 0) {
        status = 'empty';
        statusCode = 0;
      } else if (occupiedCount > 0) {
        status = 'occupied';
        statusCode = 1;
      } else {
        status = 'unknown';
        statusCode = 3;
      }

      const offlineText = offlineCount > 0 ? ` | 訊號離線: ${offlineCount} 格` : '';
      addressDesc = `即時空位: ${emptyCount} 格 | 有車: ${occupiedCount} 格${offlineText} | 總格數: ${total > 0 ? total : totalSensors} 格 (地磁覆蓋 ${totalSensors} 格)`;

    } else if (!isNaN(rawAvail) && rawAvail >= 0) {
      // 2. 官方頂層概估值 (次要可信度)
      sensorDetail = {
        dataSource: 'estimate',
        emptyCount: rawAvail,
        totalSpaces: total,
      };

      if (rawAvail > 0) {
        status = 'empty';
        statusCode = 0;
      } else {
        status = 'occupied';
        statusCode = 1;
      }

      addressDesc = `剩餘空位: ${rawAvail} 格 (官方概估值) | 總格數: ${total > 0 ? total : '未知'}`;

    } else {
      // 3. 無即時動態/未感測路段 (rawAvail === -99)
      sensorDetail = {
        dataSource: 'none',
        totalSpaces: total,
      };

      status = 'unknown';
      statusCode = 3;
      addressDesc = `無即時動態資訊 (請依現場標示為準) | 總格數: ${total > 0 ? total : '未知'}`;
    }

    const carType = String(item.roadSegCarType || '1').toUpperCase();
    let spotType: SpotType = 'general';
    let typeLabel = '一般車格';

    if (carType === '2' || carType === 'M') {
      spotType = 'motorcycle';
      typeLabel = '機車格';
    } else if (carType === 'HM') {
      spotType = 'motorcycle';
      typeLabel = '重型機車格';
    } else if (carType === 'T') {
      spotType = 'loading';
      typeLabel = '大客車格';
    } else if (carType === 'CM') {
      spotType = 'general';
      typeLabel = '汽機車共用格';
    } else if (roadName.includes('身障') || roadName.includes('身心障礙')) {
      spotType = 'disability';
      typeLabel = '身障專用格';
    } else if (roadName.includes('孕婦') || roadName.includes('親子')) {
      spotType = 'maternity';
      typeLabel = '孕婦親子格';
    } else if (roadName.includes('充電')) {
      spotType = 'charging';
      typeLabel = '綠能充電格';
    } else if (roadName.includes('卸貨') || roadName.includes('貨')) {
      spotType = 'loading';
      typeLabel = '裝卸貨專用';
    }

    const payTime = item.roadSegtimeStart && item.roadSegtimeEnd
      ? `${item.roadSegtimeStart}-${item.roadSegtimeEnd}`
      : FEE_NOT_PROVIDED;
    // 官方路邊費率只有金額（例如「50元」），沒有註明計時或計次
    const roadFee = String(item.roadSegFee || '');
    const feeInfo = /^\d+元$/.test(roadFee) ? `${roadFee}（計時或計次依現場公告）` : roadFee || FEE_NOT_PROVIDED;

    let updatedAt = fetchedAt;
    if (item.roadSegUpdatetime && typeof item.roadSegUpdatetime === 'string' && item.roadSegUpdatetime.length >= 15) {
      const u = item.roadSegUpdatetime;
      updatedAt = `${u.slice(0, 4)}-${u.slice(4, 6)}-${u.slice(6, 8)}T${u.slice(9, 11)}:${u.slice(11, 13)}:${u.slice(13, 15)}`;
    }

    return {
      id: item.roadSegID ? `TPE-ROAD-${item.roadSegID}` : `TPE-ROAD-${index}`,
      city: 'taipei',
      district,
      roadName,
      addressDesc,
      lat: null,
      lng: null,
      status,
      statusCode,
      type: spotType,
      typeLabel,
      feeInfo,
      payTime,
      feeNote: roadFee ? buildFeeNote(TAIPEI_FEE_SOURCE, '資料時間', updatedAt) : undefined,
      updatedAt,
      sensorDetail,
      rawSourceData: item,
    };
  });
}

const TAICHUNG_DIRECT_URL =
  'https://newdatacenter.taichung.gov.tw/api/v1/no-auth/resource.download?rid=1744bc00-cd16-48f3-9632-309f364662bb';

/** 臺中市府會阻擋境外主機，改由使用者的瀏覽器直接向官方取得；失敗時回傳 null，再走伺服器 */
async function fetchTaichungDirect(): Promise<ParkingSpot[] | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(TAICHUNG_DIRECT_URL, { signal: controller.signal });
    if (!response.ok) return null;
    const json = await response.json();
    const rows = Array.isArray(json) ? json : json?.result || json?.records || [];
    return rows.length > 0 ? adaptTaichungData(rows, new Date().toISOString()) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function fetchRealSpotsForCity(cityId: string): Promise<ParkingSpot[]> {
  if (cityId === 'taichung') {
    const direct = await fetchTaichungDirect();
    if (direct) return direct;
  }
  const response = await fetch(`/api/parking/${cityId}`);
  if (!response.ok) {
    let errMessage = '無法取得即時車位資料，請 5 分鐘後再試';
    try {
      const errJson = await response.json();
      if (errJson?.error) errMessage = errJson.error;
    } catch (_) {}
    throw new Error(errMessage);
  }
  
  const data = await response.json();
  // 來源未提供時間時，使用伺服器實際抓取的時間，而不是使用者開啟畫面的時間
  const fetchedAt = response.headers.get('X-Fetched-At') || new Date().toISOString();
  const adapter = CITY_DATA_ADAPTERS[cityId];
  if (adapter) {
    return adapter(data, fetchedAt);
  }
  return Array.isArray(data) ? data : [];
}

export async function fetchParkingSpots(cityId: string): Promise<ParkingSpot[]> {
  return fetchRealSpotsForCity(cityId);
}

export async function fetchRealTaipeiSpots(): Promise<ParkingSpot[]> {
  return fetchRealSpotsForCity('taipei');
}

export async function fetchRealNewTaipeiSpots(): Promise<ParkingSpot[]> {
  return fetchRealSpotsForCity('newtaipei');
}

export async function fetchRealTaichungSpots(): Promise<ParkingSpot[]> {
  return fetchRealSpotsForCity('taichung');
}

const NTP_AREA_CODE_MAP: Record<string, string> = {
  '65000010': '板橋區',
  '65000020': '三重區',
  '65000030': '中和區',
  '65000040': '永和區',
  '65000050': '新莊區',
  '65000060': '新店區',
  '65000070': '樹林區',
  '65000080': '鶯歌區',
  '65000090': '三峽區',
  '65000100': '淡水區',
  '65000110': '汐止區',
  '65000130': '土城區',
  '65000140': '蘆洲區',
  '65000150': '五股區',
  '65000160': '泰山區',
  '65000170': '林口區',
  '65000180': '深坑區',
  '65000230': '八里區',
};

// 新北市一般格以外的車格，一般小型車不可停，需與一般空位分開計算
const NTP_SPECIAL_TYPES: Record<string, { type: SpotType; label: string }> = {
  '汽車身心障礙專用': { type: 'disability', label: '身障專用格' },
  '裝卸貨專用停車位': { type: 'loading', label: '裝卸貨專用' },
  '大型車停車位': { type: 'loading', label: '大型車格' },
  '機車停車位': { type: 'motorcycle', label: '機車格' },
  '家長接送區': { type: 'loading', label: '家長接送區' },
  '時段性禁停停車位': { type: 'loading', label: '時段性禁停格' },
};

function adaptNewTaipeiData(rawData: any[], fetchedAt = new Date().toISOString()): ParkingSpot[] {
  if (!Array.isArray(rawData)) return [];

  const grouped = new Map<string, any[]>();
  const seenIds = new Set<string>();
  for (const item of rawData) {
    if (!item) continue;
    // 來源更新途中分頁可能重複，以 id 去重
    if (item.id !== undefined) {
      if (seenIds.has(String(item.id))) continue;
      seenIds.add(String(item.id));
    }
    const district = item.district || item.area_name || item.AREA_NAME || NTP_AREA_CODE_MAP[item.areacode] || '新北市';
    const roadName = item.roadname || item.road_name || item.ROAD_NAME || item.address || '路段名稱';
    const special = NTP_SPECIAL_TYPES[item.name] ? item.name : '';
    const groupKey = `${district}__${roadName}__${special}`;
    const existing = grouped.get(groupKey) || [];
    existing.push(item);
    grouped.set(groupKey, existing);
  }

  const result: ParkingSpot[] = [];

  grouped.forEach((items, groupKey) => {
    const [district, roadName, special] = groupKey.split('__');
    const spotKind = NTP_SPECIAL_TYPES[special] ?? { type: 'general' as SpotType, label: '一般車格' };
    let emptyCount = 0;
    let occupiedCount = 0;
    let offlineCount = 0;

    let latSum = 0;
    let lngSum = 0;
    let validCoordCount = 0;

    const cellList: Array<{
      cellId: string;
      status: SpotStatus;
      statusCode: number;
      lat?: number | null;
      lng?: number | null;
    }> = [];

    const firstItem = items[0] || {};
    const payTime = firstItem.pay_time || (firstItem.day && firstItem.hour ? `${firstItem.day} ${firstItem.hour}` : FEE_NOT_PROVIDED);
    // 同一路段可能有不同費率，不可只取第一格
    const fees = [...new Set(items.map((i) => String(i.fee || i.paycash || i.pay || '').trim()).filter(Boolean))];
    const feeInfo = fees.length === 0 ? FEE_NOT_PROVIDED : fees.length <= 3 ? fees.join('；') : '同路段有多種費率，請依現場公告';

    items.forEach((item, idx) => {
      // parkingstatus：2 空位、1 有車；3、4、5 為無感測或異常，不可算成空位
      const code = String(item.parkingstatus);
      const status: SpotStatus = code === '2' ? 'empty' : code === '1' ? 'occupied' : 'maintenance';
      const statusCode = status === 'empty' ? 0 : status === 'occupied' ? 1 : 2;

      if (status === 'empty') emptyCount++;
      else if (status === 'occupied') occupiedCount++;
      else offlineCount++;

      const lat = parseFloat(item.latitude || item.lat || item.LATITUDE);
      const lng = parseFloat(item.longitude || item.lng || item.LONGITUDE);

      if (!isNaN(lat) && !isNaN(lng) && lat >= 21.8 && lat <= 25.5 && lng >= 119.5 && lng <= 122.5) {
        latSum += lat;
        lngSum += lng;
        validCoordCount++;
      }

      cellList.push({
        cellId: String(item.cellid || item.id || idx),
        status,
        statusCode,
        lat: !isNaN(lat) ? lat : null,
        lng: !isNaN(lng) ? lng : null,
      });
    });

    const totalSpaces = items.length;
    const roadStatus: SpotStatus = emptyCount > 0 ? 'empty' : occupiedCount > 0 ? 'occupied' : 'unknown';
    const roadStatusCode = emptyCount > 0 ? 0 : occupiedCount > 0 ? 1 : 3;

    const avgLat = validCoordCount > 0 ? Number((latSum / validCoordCount).toFixed(6)) : null;
    const avgLng = validCoordCount > 0 ? Number((lngSum / validCoordCount).toFixed(6)) : null;

    const offlineText = offlineCount > 0 ? ` | 無訊號: ${offlineCount} 格` : '';
    const addressDesc = `即時空位: ${emptyCount} 格 | 有車: ${occupiedCount} 格${offlineText} | 總格數: ${totalSpaces} 格 (即時動態感測)`;

    result.push({
      id: `NTP-ROAD-${district}-${roadName}${special ? `-${special}` : ''}`,
      city: 'newtaipei',
      district,
      roadName,
      addressDesc,
      lat: avgLat,
      lng: avgLng,
      status: roadStatus,
      statusCode: roadStatusCode,
      type: spotKind.type,
      typeLabel: spotKind.label,
      feeInfo,
      payTime,
      feeNote: fees.length > 0 ? buildFeeNote('新北市政府交通局', '抓取時間', fetchedAt) : undefined,
      updatedAt: firstItem.update_time || fetchedAt,
      sensorDetail: {
        dataSource: 'realtime_sensor',
        emptyCount,
        occupiedCount,
        offlineCount,
        totalSensors: totalSpaces,
        totalSpaces,
        cellList,
      },
      rawSourceData: items,
    });
  });

  return result;
}

function adaptTaichungData(rawData: any[], fetchedAt = new Date().toISOString()): ParkingSpot[] {
  if (!Array.isArray(rawData)) return [];

  const grouped = new Map<string, any[]>();
  for (const item of rawData) {
    if (!item) continue;
    const secId = String(item.Section_ID || item.section_id || '000');
    // PS_type：0 為一般車格，其餘為專用格，需分開計算
    const special = String(item.PS_type ?? item.ps_type ?? '0') !== '0';
    const groupKey = `${secId}__${special ? '1' : ''}`;
    const existing = grouped.get(groupKey) || [];
    existing.push(item);
    grouped.set(groupKey, existing);
  }

  const result: ParkingSpot[] = [];

  grouped.forEach((items, groupKey) => {
    const [secId, special] = groupKey.split('__');
    const secInfo = TAICHUNG_SECTION_MAP[secId];
    const rawRoadName = secInfo?.roadName || (secId !== '000' ? `路段 #${secId}` : '路段名稱');
    const district = secInfo?.district || TAICHUNG_SECTION_DISTRICT_MAP[secId] || '其他區';
    const isApproximate = secInfo?.isApproximate || false;
    const riskNote = secInfo?.riskNote || undefined;

    const roadName = isApproximate && !rawRoadName.startsWith('約 ') ? `約 ${rawRoadName}` : rawRoadName;

    let emptyCount = 0;
    let occupiedCount = 0;
    let offlineCount = 0;

    let latSum = 0;
    let lngSum = 0;
    let validCoordCount = 0;

    const cellList: Array<{
      cellId: string;
      status: SpotStatus;
      statusCode: number;
      lat?: number | null;
      lng?: number | null;
    }> = [];

    const firstItem = items[0] || {};
    // 臺中市開放資料目前沒有費率與收費時段欄位
    const payTime = firstItem.PayTime || FEE_NOT_PROVIDED;
    const feeInfo = firstItem.Fee || FEE_NOT_PROVIDED;

    items.forEach((item, idx) => {
      // status：0 空位、1 有車、2 故障；缺值或其他代碼不可算成空位
      const code = String(item.status ?? item.Status ?? '');
      const status: SpotStatus = code === '0' ? 'empty' : code === '1' ? 'occupied' : 'maintenance';
      const statusCode = status === 'empty' ? 0 : status === 'occupied' ? 1 : 2;
      if (status === 'empty') emptyCount++;
      else if (status === 'occupied') occupiedCount++;
      else offlineCount++;

      const lat = parseFloat(item.Lat || item.Latitude || item.lat);
      const lng = parseFloat(item.Lng || item.Longitude || item.lng);

      if (!isNaN(lat) && !isNaN(lng) && lat >= 21.8 && lat <= 25.5 && lng >= 119.5 && lng <= 122.5) {
        latSum += lat;
        lngSum += lng;
        validCoordCount++;
      }

      cellList.push({
        cellId: String(item.PS_ID || idx),
        status,
        statusCode,
        lat: !isNaN(lat) ? lat : null,
        lng: !isNaN(lng) ? lng : null,
      });
    });

    const totalSpaces = items.length;
    let roadStatus: SpotStatus = 'empty';
    let roadStatusCode = 0;

    if (emptyCount > 0) {
      roadStatus = 'empty';
      roadStatusCode = 0;
    } else if (occupiedCount > 0) {
      roadStatus = 'occupied';
      roadStatusCode = 1;
    } else {
      roadStatus = 'maintenance';
      roadStatusCode = 2;
    }

    const avgLat = validCoordCount > 0 ? Number((latSum / validCoordCount).toFixed(6)) : null;
    const avgLng = validCoordCount > 0 ? Number((lngSum / validCoordCount).toFixed(6)) : null;

    const offlineText = offlineCount > 0 ? ` | 維護中: ${offlineCount} 格` : '';
    const addressDesc = `即時空位: ${emptyCount} 格 | 有車: ${occupiedCount} 格${offlineText} | 總格數: ${totalSpaces} 格 (即時動態感測)`;

    result.push({
      id: `TCC-ROAD-${secId}${special ? '-special' : ''}`,
      city: 'taichung',
      district,
      roadName,
      addressDesc,
      lat: avgLat,
      lng: avgLng,
      status: roadStatus,
      statusCode: roadStatusCode,
      type: special ? 'loading' : 'general',
      typeLabel: special ? '專用車格' : '一般車格',
      feeInfo,
      payTime,
      feeNote: firstItem.Fee ? buildFeeNote('臺中市政府交通局', '抓取時間', fetchedAt) : undefined,
      updatedAt: firstItem.UpdateTime || fetchedAt,
      sensorDetail: {
        dataSource: 'realtime_sensor',
        emptyCount,
        occupiedCount,
        offlineCount,
        totalSensors: totalSpaces,
        totalSpaces,
        isApproximate,
        riskNote,
        cellList,
      },
      rawSourceData: items,
    });
  });

  return result;
}

export const CITY_DATA_ADAPTERS: Record<string, (data: any[], fetchedAt?: string) => ParkingSpot[]> = {
  taipei: adaptTaipeiData,
  newtaipei: adaptNewTaipeiData,
  taichung: adaptTaichungData,
};
