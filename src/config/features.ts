/**
 * 費率資料尚待 2027 年元旦後的公告確認，確認前不在畫面上顯示金額與收費時段。
 * 恢復時改為 true，並同步恢復 api/analyze.ts 的費率說明。
 */
export const SHOW_FEES: boolean = false;
export const FEE_PENDING_TEXT = '費率確認中，請依現場公告';
