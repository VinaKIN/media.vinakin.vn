import { dayAt, steps, type Book } from "../../logic/model";
import { actors, advances, pending, roles, stages, type Lab, type Order } from "./model";

export const views = {
  manager: "Trưởng nhóm",
  director: "Giám đốc",
  sales: "Kinh doanh",
  tech: "Kỹ thuật",
  dispatch: "Điều phối",
  hr: "Nhân sự",
  staff: "Cá nhân",
};
export type Lens = keyof typeof views;
export type Ticket = {
  id: string;
  title: string;
  due: string;
  group: "order" | "task" | "staff";
  action: string;
  owner: string;
  priority: boolean;
};
export function scope(lab: Lab, b: Book, role: string) {
  const admin = role === "manager" || role === "director";
  const active = b.staff.some(p => p.phase === 2 && p.id === role);
  return {
    admin,
    orders: lab.orders.filter(o => admin || (active && o.sale === role)),
    tasks: b.tasks.filter(t => admin || (active && (t.tech === role || t.sales === role))),
  };
}
export function work(lab: Lab, b: Book, role: string, lens: Lens, today: string) {
  const { admin, orders, tasks } = scope(lab, b, role);
  const list: Ticket[] = [];
  const focus = admin ? lens : "staff";
  for (const o of orders.filter(pending)) {
    const actor = actors[o.stage];
    if (focus === "tech" || focus === "hr") continue;
    if (focus === "dispatch" && !["plant","store","ship"].includes(actor)) continue;
    if (focus === "director" && o.due > today && o.stage !== "review") continue;
    list.push({id:o.id, title:o.name, group:"order", due:o.due, action:advances[o.stage],
      owner:roles[actor], priority:o.stage === "review" || o.stage === "debt"});
  }
  for (const t of tasks) {
    if (t.cancel === 3 || (t.stage === 3 && !t.cancel && t.extra !== 1)) continue;
    if (focus === "dispatch" || focus === "hr") continue;
    if (focus === "tech" && t.stage !== 0 && t.extra !== 1) continue;
    if (focus === "sales" && t.stage === 0 && !t.cancel) continue;
    const priority = !!t.cancel || t.extra === 1;
    if (focus === "director" && !priority && t.due > today) continue;
    list.push({id:t.id, title:t.name, group:"task", due:t.due, priority,
      action:t.cancel ? "Đề nghị hủy" : t.extra === 1 ? "Xét phát sinh" : steps[t.stage],
      owner:t.cancel === 2 ? "Giám đốc" : priority ? "Quản lý" : t.stage === 0 ? "Kỹ thuật" : "Kinh doanh"});
  }
  if (admin && focus === "hr") for(const p of b.staff.filter(p=>p.phase<2)){
    list.push({id:p.id, title:p.name, group:"staff", due:p.joined, priority:false,
      action:p.phase === 0 ? "Bổ sung hồ sơ" : "Bàn giao", owner:"Nhân sự"});
  }
  return list.sort((a,b)=>a.due.localeCompare(b.due) || Number(b.priority)-Number(a.priority) || a.id.localeCompare(b.id));
}

// Tách đơn minh họa khỏi sổ đơn hàng và tính doanh số.
export function example(today: string): Order {
  return {id:"VK-026",name:"Nhà vườn · 12 bộ cửa",stage:"factory",doc:"DDH-026",
    sale:"sale",brand:"Dòng A",dealer:"Đại lý mẫu",showroom:"Đông",quote:"BG-026 · v3",
    qty:12,delivered:0,total:96000000,created:today,due:dayAt(Date.parse(today)+7*86400000),
    steps:[{name:"Xác minh kích thước ô chờ",done:true},{name:"Chốt bản vẽ sản xuất",done:false}],
    trail:[{on:today,by:"sale",note:"Đã nhận cọc · chờ sản xuất"}],returns:[]};
}
export const scenarios = {
  size: "Đổi kích thước", fix: "Sửa lỗi bản vẽ", shift: "Thiếu thợ lắp", cancel: "Khách xin hủy",
};
export type Scenario = keyof typeof scenarios;
export function impact(o: Order, kind: Scenario, count: number) {
  const left = Math.max(0, o.qty-o.delivered);
  const closed = !pending(o);
  const keep = "Giữ kỳ đã khóa. Mô phỏng không thay đổi chứng từ, lịch, KPI hoặc lương.";
  if (closed) return {title: stages[o.stage], owner:"Quản lý", points:keep,
    actions:["Đơn đã kết thúc. Tra cứu lịch sử và xử lý điều chỉnh bằng hồ sơ riêng."]};
  if (kind === "cancel") return {title:"Đề nghị hủy · Chờ đối chiếu",owner:"Quản lý và kế toán", points:keep,
    actions:[o.id==="VK-026" ? "Đã có cọc. Đối chiếu chứng từ trước khi trình." : "Kiểm tra khoản cọc và thanh toán. Chưa có dữ liệu thu tiền tại đây.",
      o.delivered ? "Đã giao "+o.delivered+"/"+o.qty+". Tách phần đã giao để đối chiếu với kho." : "Kiểm tra đơn mua, trạng thái sản xuất và phiếu xuất mới nhất.",
      "Xác định cấp duyệt theo Thiết lập. Thiếu cấu hình thì dừng. Chưa hủy đơn và chưa hoàn tiền."]};
  if (kind==="shift") return {title:"Lịch giả định · Thiếu 1 trong 3 thợ",owner:"Điều phối",
    points:"Không ghi công theo lịch dự kiến. Đổi người không tạo thêm KPI.",
    actions:["Kiểm tra kỹ năng, ca và thời gian di chuyển của người thay.",
      "Phương án A · Mượn 1 thợ từ đội B nếu không trùng lịch.",
      "Phương án B · Lùi 1 ngày nếu đội A đủ người và khách xác nhận."]};
  if(!left) return {title:"Đã giao đủ",owner:"Nghiệm thu",points:keep,
    actions:["Đối chiếu biên bản bàn giao và mở yêu cầu xử lý sau giao."]};
  if(!Number.isSafeInteger(count)||count<1||count>left) return null;
  const fix=kind==="fix";
  return {title:"Ảnh hưởng "+count+"/"+o.qty+" bộ",owner:"Kỹ thuật → Kinh doanh",
    points:fix ? "Sửa lại vẫn tính việc gốc một lần. Không tự trừ lương." : "Ghi nhận việc gốc một lần. Chỉ ghi thêm khi có mã phát sinh được duyệt và hoàn thành.",
    actions:[
      fix ? "Đối chiếu phiếu đo với "+o.quote+". Trả đúng người sửa và giữ lịch sử." :
        "Lập bản nháp thay thế "+o.quote+". Đối chiếu số đo và phần chênh lệch.",
      "Rà lại "+count+" bộ. "+(left>count ? "Kiểm tra khả năng tách "+(left-count)+" bộ chưa giao còn lại." : "Toàn bộ phần chưa giao cần đối chiếu.")+
        (o.delivered ? " Giữ riêng "+o.delivered+" bộ đã giao." : ""),
      fix ? "Kiểm tra bản sửa và thu hồi tệp cũ trước khi phát hành lại." :
        "Chờ khách xác nhận giá và lịch trước khi cập nhật đơn đặt."
    ]};
}
