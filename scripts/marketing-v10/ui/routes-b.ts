import type { Destination } from "./kit";
type Tab = [label: string, page: Destination, hash?: string];
type Area = [label: string, tabs: Tab[]];
export const sections: [string, Area[]][] = [
  [
    "00 · Điều hành",
    [
      [
        "Bàn làm việc",
        [
          ["Tổng quan", "Dashboard"],
          ["Bàn theo vai trò","Dashboard","desk"],
          ["Tổ chức việc", "Dashboard", "work"],
          ["Phân tích kênh", "Dashboard", "channels"],
        ],
      ],
      [
        "Phễu và báo cáo",
        [
          ["Phễu", "Báo cáo", "funnel"],
          ["Bản đồ vận hành", "Dashboard", "map"],
          ["Hiệu quả", "Báo cáo"],
          ["Chi phí", "Chi phí"],
          ["Quy tắc", "Báo cáo", "limits"],
        ],
      ],
      [
        "Chiến dịch",
        [
          ["Hồ sơ", "Chiến dịch"],
          ["Kiểm tra chuỗi", "Chiến dịch", "audit"],
        ],
      ],
    ],
  ],
  [
    "01 · Quản lý nội dung",
    [
      [
        "Xưởng nội dung AI",
        [
          ["Soạn bằng AI", "Studio nội dung", "ai-write"],
          ["Bài viết", "Studio nội dung"],
          ["Luồng sản xuất","Studio nội dung","board"],
          ["Kế hoạch tháng", "Studio nội dung", "ai-plan"],
        ],
      ],
      [
        "Hình ảnh và video",
        [
          ["Làm ảnh", "Banner", "ai-image"],
          ["Làm video", "Banner", "ai-video"],
          ["Banner", "Banner"],
          ["Thư viện", "Banner", "library"],
        ],
      ],
      ["Lịch đăng tự động", [["Lịch", "Lịch đăng"],["Lịch tuần","Lịch đăng","planner"]]],
    ],
  ],
  [
    "02 · Phân phối và CSKH",
    [
      [
        "Đăng đa kênh",
        [
          ["Phân phối", "Lịch đăng", "publish"],
          ["Nhóm Zalo", "Lịch đăng", "publish/groups"],
          ["Zalo của Sale", "Lịch đăng", "publish/sales-zalo"],
          ["Nhật ký", "Lịch đăng", "publish/log"],
        ],
      ],
      [
        "Website và form",
        [
          ["Landing page", "Landing page"],
          ["Kho mẫu landing","Landing page","landing-library"],
          ["Form", "Form"],
          ["CTA", "CTA"],
          ["Link theo dõi", "URL tracking"],
        ],
      ],
      ["Email Marketing", [["Email", "Email"],["Email theo giờ","Email","schedule"],["Kho mẫu email","Email","email-library"]]],
      ["Zalo ZNS", [["Zalo ZNS", "Zalo ZNS"]]],
      ["SMS Brandname", [["SMS Brandname", "SMS Brandname"]]],
      [
        "Workflow",
        [
          ["Kịch bản chăm sóc", "Workflow"],
          ["Trình dựng","Workflow","designer"],
          ["Tiếp thị lại","Workflow","remarketing"],["Chiến lược chăm sóc","Workflow","care"],["Nhật ký vận hành","Workflow","care-log"],
          ["Tự động hóa Email", "Workflow", "workflow/email"],
        ],
      ],
    ],
  ],
  [
    "03 · Dữ liệu khách hàng",
    [
      ["Tiếp nhận dữ liệu", [["Tất cả nguồn","Lead Data","intake"],["Dữ liệu từ Sale","Lead Data","field"],["Phân luồng","Lead Data","routing"],["Lỗi và đối soát","Lead Data","exceptions"]]],
      [
        "Hộp thư & Bot lọc khách",
        [
          ["Hộp thư", "Hộp thư"],
          ["Phân công","Hộp thư","conversations"],
          ["Kết quả lọc", "Hộp thư", "qualify"],
          ["Kịch bản hỏi", "Hộp thư", "qualify/script"],
          ["Luật chấm và giao", "Hộp thư", "qualify/rules"],
        ],
      ],
      [
        "Khách hàng",
        [
          ["Lead", "Lead Data"],["Bảng Lead","Lead Data","pipeline"],["Hồ sơ 360°","Lead Data","profiles"],["Vòng đời","Lead Data","lifecycle"],["Lịch sử chăm sóc","Lead Data","history"],
          ["Hồ sơ khách", "Liên hệ"],
          ["Nhóm khách", "Nhóm liên hệ"],["Phân nhóm","Liên hệ","segments"],
          ["Điểm tiềm năng", "Điểm tiềm năng"],
        ],
      ],
      [
        "Bàn giao Sale",
        [
          ["Lead đã giao", "CRM Kinh doanh"],["Ghi nhận khách","CRM Kinh doanh","capture"],
          ["GERTIO", "GERTIO"],
          ["ROMADIO", "ROMADIO"],
        ],
      ],
    ],
  ],
  [
    "Hệ thống",
    [
      ["Tri thức AI", [["Tri thức AI", "Tri thức AI"]]],
      ["Trung tâm kết nối", [["Trung tâm kết nối", "Trung tâm kết nối"],["Quyền Marketing","Trung tâm kết nối","permissions"]]],
      ["Trung tâm Chatbot", [["Trung tâm Chatbot", "Trung tâm Chatbot"]]],
      ["Cài đặt", [["Cài đặt", "Cài đặt"]]],
    ],
  ],
];
export const groups = sections.flatMap(([, a]) => a);
export const routeTab = (h: string) =>
  groups.flatMap(([, ts]) => ts).find(([, , hash]) => hash === h && !!hash);
