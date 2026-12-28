// Cấu hình ứng dụng mẫu. Mã truy cập không thay đổi khi Admin đổi tên hay thứ tự.
export type Column = { label: string; kind: "text" | "number" | "date" };
export type Scope = { id: string; team: string };
export function title(input: string) {
  const text = input.normalize("NFC").trim().replace(/\s+/g, " ");
  if (!text || text.length > 70 || /[<>\u0000-\u001f]/.test(text))
    throw Error("Tên cần từ 1 đến 70 ký tự, không có dấu ngoặc nhọn.");
  return text;
}
function key(s: string) {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replaceAll("đ","d");
}
export function unique(input: string, others: string[]) {
  const value = title(input);
  if (others.some(s=>key(s)===key(value))) throw Error("Tên đã tồn tại. Hãy đặt tên khác.");
  return value;
}
export function code(input: string, inUse: string[]) {
  const value = input.trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9_-]{1,29}$/.test(value))
    throw Error("Mã từ 2 đến 30 ký tự, bắt đầu bằng chữ cái, dùng chữ không dấu, số, gạch ngang hoặc gạch dưới.");
  if (inUse.some(s=>s.toUpperCase()===value)) throw Error("Mã đã tồn tại.");
  return value;
}
export function rank(input: string) {
  const n = Number(input);
  if (!Number.isSafeInteger(n) || n <= 0) throw Error("Thứ tự phải là số nguyên dương.");
  return n;
}
export function columns(labels: string[], types: string[], previous: Column[] = []): Column[] {
  if (!labels.length || types.length !== labels.length || previous.length>labels.length)
    throw Error("Giữ lại các cột đang có và khai báo ít nhất một cột.");
  const result: Column[]=[];
  labels.forEach((label,i)=>{
    const kind=types[i];
    if (kind!=="text" && kind!=="number" && kind!=="date") throw Error("Kiểu dữ liệu không hợp lệ.");
    if(previous[i] && previous[i].kind!==kind) throw Error("Giữ kiểu dữ liệu cũ để đọc được các dòng đã lưu.");
    result.push({label:unique(label,result.map(x=>x.label)),kind});
  });
  return result;
}
export function values(cols: Column[], data: string[]) {
  if (!data[0]?.trim() || data.length!==cols.length) throw Error("Nhập cột đầu tiên và kiểm tra số cột.");
  return cols.map(({kind,label},i)=>{
    const value=data[i].trim();
    if (value.length>180) throw Error("Mỗi ô tối đa 180 ký tự.");
    if (value && kind==="number" && !Number.isFinite(Number(value))) throw Error("Kiểm tra giá trị số ở cột "+label);
    if (value && kind==="date" && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0,10)!==value))
      throw Error("Kiểm tra ngày ở cột "+label);
    return value;
  });
}
export function inScope(actor:Scope,owner:Scope,scope:number) {
  if(!actor.id || !owner.id || ![0,1,2,3].includes(scope))return false;
  return scope===3 || actor.id===owner.id || (scope>=1 && !!actor.team && actor.team===owner.team);
}
export function authorize(actor:{admin:boolean;active:boolean}, op:string, permission:{ops:string;scope:number}, enabled:boolean) {
  if (!actor.active || !enabled || !"0123".includes(op) || op.length!==1 || !permission.ops.includes(op) ||
    (["2","3"].includes(op) && !permission.ops.includes("1")))
    throw Error("Không có quyền thực hiện thao tác này.");
  return permission.scope;
}
export function assertAdmin(active:boolean,base:string) {
  if (!active || base!=="admin") throw Error("Chỉ Admin hệ thống đang hoạt động được thực hiện.");
}
