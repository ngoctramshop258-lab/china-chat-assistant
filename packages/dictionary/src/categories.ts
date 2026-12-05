export const CATEGORIES = [
  { id: "electric-home", vi: "Điện dân dụng" },
  { id: "electric-equipment", vi: "Thiết bị điện" },
  { id: "cctv", vi: "Camera giám sát" },
  { id: "network", vi: "Thiết bị mạng" },
  { id: "machinery", vi: "Máy móc công nghiệp" },
  { id: "electronics", vi: "Linh kiện điện tử" },
  { id: "sanitary", vi: "Thiết bị vệ sinh" },
  { id: "toilet-parts", vi: "Phụ kiện bồn cầu" },
  { id: "building", vi: "Vật liệu xây dựng" },
  { id: "household", vi: "Đồ gia dụng" },
  { id: "logistics", vi: "Vận chuyển và logistics" },
  { id: "trade", vi: "Thanh toán và thương mại" },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];
