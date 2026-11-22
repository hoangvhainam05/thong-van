// Danh mục sản phẩm mẫu. volume (m3) và install (phút) dùng cho tối ưu tuyến.
export const CATEGORIES = [
  { id: "may-giat", name: "Máy giặt", icon: "washer" },
  { id: "tu-lanh", name: "Tủ lạnh", icon: "fridge" },
  { id: "dieu-hoa", name: "Điều hoà", icon: "ac" },
  { id: "tivi", name: "Tivi", icon: "tv" },
  { id: "may-say", name: "Máy sấy", icon: "dryer" },
  { id: "loc-nuoc", name: "Máy lọc nước", icon: "purifier" },
  { id: "nong-lanh", name: "Bình nóng lạnh", icon: "heater" },
  { id: "gia-dung", name: "Gia dụng", icon: "small" },
];

// [tên, hãng, danh mục, giá, giá cũ|null, thể tích m3, khối lượng kg, phút lắp đặt, bảo hành tháng]
const RAW = [
  ["Máy giặt cửa trước Inverter 9 kg", "Samsung", "may-giat", 8990000, 10490000, 0.45, 68, 20, 24],
  ["Máy giặt cửa trước AI DD 10 kg", "LG", "may-giat", 11490000, 12990000, 0.48, 72, 20, 24],
  ["Máy giặt cửa trên 10 kg", "Panasonic", "may-giat", 6490000, null, 0.40, 40, 15, 12],
  ["Máy giặt cửa trên 8,5 kg", "Aqua", "may-giat", 4590000, 4990000, 0.38, 35, 15, 24],
  ["Máy giặt sấy 10,5/7 kg", "Electrolux", "may-giat", 15990000, 17990000, 0.50, 80, 25, 24],
  ["Tủ lạnh Inverter 2 cánh 322 lít", "Samsung", "tu-lanh", 9490000, 10990000, 0.85, 62, 10, 24],
  ["Tủ lạnh Inverter 4 cánh 511 lít", "Toshiba", "tu-lanh", 17990000, 19990000, 1.20, 95, 15, 24],
  ["Tủ lạnh Side by Side 635 lít", "LG", "tu-lanh", 22990000, 25990000, 1.45, 115, 15, 24],
  ["Tủ lạnh mini 90 lít", "Aqua", "tu-lanh", 2990000, null, 0.25, 22, 5, 12],
  ["Tủ lạnh 3 cánh 380 lít", "Panasonic", "tu-lanh", 13490000, 14990000, 1.00, 75, 10, 24],
  ["Điều hoà 1 chiều Inverter 9.000 BTU", "Daikin", "dieu-hoa", 9990000, 10990000, 0.32, 36, 75, 12],
  ["Điều hoà 1 chiều Inverter 12.000 BTU", "Panasonic", "dieu-hoa", 12490000, 13490000, 0.36, 40, 90, 12],
  ["Điều hoà 2 chiều Inverter 12.000 BTU", "LG", "dieu-hoa", 13990000, null, 0.38, 42, 90, 24],
  ["Điều hoà 1 chiều 18.000 BTU", "Casper", "dieu-hoa", 11290000, 12490000, 0.45, 52, 100, 36],
  ["Điều hoà 2 chiều Inverter 24.000 BTU", "Daikin", "dieu-hoa", 26490000, 28990000, 0.55, 65, 120, 12],
  ["Smart Tivi 4K 55 inch", "Samsung", "tivi", 11990000, 14490000, 0.25, 18, 20, 24],
  ["Google Tivi 4K 65 inch", "Sony", "tivi", 21990000, 24990000, 0.35, 25, 30, 24],
  ["Smart Tivi 43 inch", "Casper", "tivi", 5490000, 6290000, 0.15, 9, 10, 24],
  ["Tivi OLED 4K 55 inch", "LG", "tivi", 27990000, 32990000, 0.25, 19, 25, 24],
  ["Máy sấy quần áo bơm nhiệt 9 kg", "Electrolux", "may-say", 16990000, 18490000, 0.40, 50, 15, 24],
  ["Máy sấy thông hơi 8 kg", "Toshiba", "may-say", 6990000, null, 0.35, 32, 15, 12],
  ["Máy lọc nước RO 10 lõi", "Karofi", "loc-nuoc", 6290000, 6990000, 0.20, 18, 40, 36],
  ["Máy lọc nước nóng lạnh RO", "Sunhouse", "loc-nuoc", 7490000, 8290000, 0.25, 22, 40, 24],
  ["Bình nóng lạnh 30 lít", "Ariston", "nong-lanh", 3290000, 3590000, 0.12, 15, 45, 84],
  ["Bình nóng lạnh 20 lít chống giật", "Ferroli", "nong-lanh", 2590000, null, 0.10, 12, 45, 84],
  ["Nồi cơm điện tử 1,8 lít", "Panasonic", "gia-dung", 1890000, 2190000, 0.03, 4, 0, 12],
  ["Lò vi sóng có nướng 25 lít", "Sharp", "gia-dung", 2490000, 2790000, 0.06, 13, 0, 12],
  ["Máy hút bụi không dây", "Philips", "gia-dung", 4990000, 5990000, 0.05, 3, 0, 24],
  ["Quạt đứng điều khiển từ xa", "Sunhouse", "gia-dung", 890000, 990000, 0.08, 6, 5, 12],
  ["Nồi chiên không dầu 6 lít", "Philips", "gia-dung", 2690000, 3190000, 0.04, 6, 0, 24],
  ["Máy lọc không khí", "Sharp", "gia-dung", 3990000, 4590000, 0.07, 8, 0, 12],
  ["Bếp từ đôi", "Sunhouse", "gia-dung", 3490000, 3990000, 0.05, 8, 20, 24],
];

const DESC = {
  "may-giat": "Lồng giặt lớn, động cơ Inverter tiết kiệm điện, giao kèm lắp đặt và chạy thử tại nhà.",
  "tu-lanh": "Làm lạnh đa chiều, ngăn đông mềm. Giao tận nơi, kiểm tra máy trước khi bàn giao.",
  "dieu-hoa": "Làm lạnh nhanh, vận hành êm. Giá đã gồm công lắp đặt tiêu chuẩn và 3 m ống đồng.",
  tivi: "Hình ảnh sắc nét, hệ điều hành thông minh. Hỗ trợ treo tường tại nhà.",
  "may-say": "Sấy nhẹ, chống nhăn, phù hợp mùa nồm ẩm.",
  "loc-nuoc": "Lọc sạch đạt chuẩn nước uống trực tiếp, lắp đặt và hướng dẫn thay lõi.",
  "nong-lanh": "Làm nóng nhanh, chống giật an toàn, lắp đặt tận nơi.",
  "gia-dung": "Sản phẩm nhỏ gọn, giao nhanh trong ngày.",
};

function statsForProduct(id) {
  let seed = (id ^ 0x5f3759df) >>> 0;
  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  return {
    rating: +(3 + next() * 2).toFixed(1),
    sold: 1 + Math.floor(next() * 99),
  };
}

export const PRODUCTS = RAW.map(([name, brand, category, price, oldPrice, volume, weight, install, warranty], i) => ({
  id: i + 1,
  sku: `TV-${category.slice(0, 3).toUpperCase()}-${String(i + 1).padStart(3, "0")}`,
  name: `${name} ${brand}`,
  brand,
  category,
  price,
  oldPrice,
  volume,
  weight,
  install,
  warranty,
  stock: ((i * 7) % 23) + (i % 5 === 0 ? 0 : 3),
  active: i !== 20,
  description: DESC[category],
  ...statsForProduct(i + 1),
}));
