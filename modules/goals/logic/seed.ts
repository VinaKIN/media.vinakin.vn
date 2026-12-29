import {
  blank,
  initialUnits,
  range,
  strategies,
  year,
  type Goal,
  type State,
} from "./model";
export function seed(): State {
  const y = year(),
    goals: Goal[] = [];
  const samples: [string, number, number, string, string][] = [
    ["Tăng trưởng doanh thu", 100, 86, "Phần trăm", "kd"],
    ["Doanh thu từ khách hàng cũ", 40, 32, "Phần trăm", "ct"],
    ["Tối ưu chi phí vận hành", 15, 12, "Phần trăm", "vh"],
    ["Mở rộng tệp khách hàng", 120, 96, "Người", "NV02"],
    ["Nâng mức độ hài lòng", 95, 97, "Phần trăm", "kd"],
    ["Rút ngắn thời gian phản hồi", 4, 3, "Giờ", "NV06"],
    ["Tăng tỷ lệ chuyển đổi", 30, 21, "Phần trăm", "NV03"],
    ["Chuẩn hóa bàn giao dự án", 20, 13, "Lần", "vh"],
    ["Giao hàng đúng hạn", 98, 92, "Phần trăm", "NV04"],
    ["Đào tạo kỹ năng tư vấn", 6, 4, "Lần", "kd"],
    ["Huấn luyện chăm sóc khách hàng", 24, 18, "Giờ", "ct"],
    ["Phát triển đội ngũ kỹ thuật", 10, 7, "Người", "NV05"],
  ];
  samples.forEach(([name, min, actual, ownerUnit, owner], i) => {
    const k = i + 1;
    goals.push({
      ...blank("BSC", owner),
      ...range("Năm", y),
      name,
      id: "b" + k,
      code: "BSC-" + String(k).padStart(2, "0"),
      strategy: strategies[i % 3],
      face: Math.floor(i / 3),
      measure: i === 5 ? "Tối đa" : "Tối thiểu",
      min: i === 5 ? null : min,
      max: i === 5 ? min : null,
      actual,
      unit: ownerUnit,
      weight: 50,
      description: "Số liệu minh họa cho kỳ " + y + ".",
      supports: i >= 3 && i % 3 === 1 ? ["b" + (k - 3)] : [],
      parent:
        i === 2 ? "m1" : i === 5 ? "b5" : i === 7 ? "b5" : i === 10 ? "m1" : "",
    });
  });
  const more: [Goal["type"], string, string, string, number, number, string][] =
    [
      ["MBO", "m1", "Nâng cao năng lực tổ chức", "", 0, 0, "ct"],
      ["KPI", "k1", "Mức độ hoàn thành kế hoạch", "", 100, 78, "NV01"],
      ["KPI", "k2", "Tiến độ nghiệm thu", "k1", 100, 78, "NV01"],
      ["OKR", "o1", "Xây dựng đội ngũ chủ động", "", 0, 0, "ct"],
      ["KR", "r1", "Đào tạo nhân sự mới", "o1", 10, 8, "NV04"],
      ["KR", "r2", "Hướng dẫn theo nhóm", "o1", 10, 6, "NV01"],
    ];
  more.forEach(([type, id, name, parent, min, actual, owner]) =>
    goals.push({
      ...blank(type, owner, "NV01", id === "k2" || type === "KR"),
      ...range("Năm", y),
      name,
      id,
      parent,
      code: type + "-" + id.toUpperCase(),
      measure: min ? "Tối thiểu" : "Không đo",
      min: min || null,
      actual: actual || null,
      unit: min ? (type === "KR" ? "Người" : "Phần trăm") : "",
      weight: parent ? 50 : null,
    }),
  );
  return {
    goals,
    version: 0,
    units: [...initialUnits],
    preferences: {},
    locked: null,
    notices: [
      "Kế hoạch năm " + y + " đã sẵn sàng.",
      "Khánh Linh đã chia sẻ mục tiêu nhóm.",
      "Khám phá cách theo dõi chỉ tiêu theo kỳ.",
    ].map((text, i) => ({
      text,
      kind: ["Hệ thống", "Hoạt động", "Khuyến mãi"][i],
      id: "n" + i,
      time: new Date(Date.now() - 3600000 * (i + 1)).toISOString(),
    })),
  };
}
