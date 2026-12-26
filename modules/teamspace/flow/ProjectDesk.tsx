import { useState } from "react";
import {
  ArrowRight, BookOpen, CalendarDays, CheckCircle2, ChevronRight, Clock3, FileText,
  FolderKanban, LayoutDashboard, ListChecks, Pin, PinOff, ScanLine, TriangleAlert, Users,
} from "lucide-react";
import { cash, dateVN, type Book } from "../logic/model";
import { actors, advances, late, net, pending, roles, stages, type Order } from "./logic/model";
import { example, impact, scenarios, scope, views, work, type Lens, type Scenario, type Ticket } from "./logic/workdesk";
import { Empty, Find, Pill, useDesk } from "./shared";

function Simulate({ order }: { order: Order }) {
  const [kind, pick] = useState<Scenario>("size");
  const left = order.qty - order.delivered;
  const [value, set] = useState(String(Math.min(left, 2)));
  const plan = impact(order, kind, Number(value));
  const resize = left > 0 && (kind === "size" || kind === "fix");
  return <section className="wf-card wd-sim" aria-label="Mô phỏng tác động">
    <div className="ts-between">
      <h2><ScanLine size={19}/> Mô phỏng tác động</h2>
      <Pill tone="blue">Chỉ xem thử</Pill>
    </div>
    <div className="wd-options">
      {(Object.keys(scenarios) as Scenario[]).map(k =>
        <button key={k} aria-pressed={kind===k} onClick={()=>pick(k)}>{scenarios[k]}</button>)}
    </div>
    {resize && <label className="wd-qty">Số bộ thay đổi
      <input type="number" min={1} max={left} step={1} value={value} onChange={e=>set(e.target.value)}/>
      <span>trong {left} bộ chưa giao</span>
    </label>}
    <div aria-live="polite" className="wd-output">
      {plan ? <>
        <div className="ts-between"><b>{plan.title}</b><small>{plan.owner}</small></div>
        {resize && order.id==="VK-026" && <p>{kind === "size" ? "Khách đổi chiều rộng từ 900 mm lên 950 mm." : "Phiếu đo ghi 950 mm, bản vẽ ghi 900 mm."}</p>}
        <ol>{plan.actions.map(action=><li key={action}>{action}</li>)}</ol>
        <p><b>KPI và lương</b> · {plan.points}</p>
      </> : <p role="alert">Nhập số nguyên từ 1 đến {left}.</p>}
    </div>
    <small>Mô phỏng độc lập. Không thay đổi đơn, lịch, KPI hay lương.</small>
  </section>;
}

function Profile({ order:o, task }: {order:Order; task?:Book["tasks"][number]}) {
  const {v, nav, who, s, today} = useDesk();
  const [tab, pick] = useState(0);
  const isSample = o.id==="VK-026";
  const events = s.runs.filter(r=>r.source===o.id);
  return <div className="wd-profile">
    <section className="wf-card">
      <div className="ts-between">
        <small>{o.id} · {o.doc} {isSample && "· Minh họa riêng"}</small>
        <Pill tone={late(o,today)?"red":pending(o)?"blue":"slate"}>{stages[o.stage]}</Pill>
      </div>
      <h2>{o.name}</h2>
      <div className="wd-info">
        <div><small>Phụ trách</small><b>{who(o.sale)}</b></div>
        <div><small>Hạn giao</small><b>{dateVN(o.due)}</b></div>
        <div><small>Đã giao</small><b>{o.delivered} / {o.qty}</b></div>
        <div><small>Giá trị đơn</small><b>{cash(o.total)}</b></div>
      </div>
      <div className="wd-options">
        {["Hồ sơ", "Tiến độ", "Nhật ký"].map((label,i)=><button key={label} aria-pressed={tab===i} onClick={()=>pick(i)}>{label}</button>)}
      </div>
      {tab===0 && <>
        <div className="wd-pair"><FileText size={18}/><div><small>Báo giá</small>
          <b>{o.quote}</b>{task && <p>{task.name} · {who(task.tech)}{task.area>0 ? " · "+task.area+" m²" : ""}</p>}
        </div>
        {task && <button className="ts-btn" onClick={()=>nav({tab:"list",view:task.id,unit:"",metric:"",q:""})}>Xem việc</button>}</div>
        <div className="wd-pair"><FolderKanban size={18}/><div><small>Showroom · Thương hiệu · Đại lý</small><b>{o.showroom} · {o.brand} · {o.dealer}</b></div></div>
        <div className="wd-pair"><CheckCircle2 size={18}/><div><small>Doanh số kỳ {v.period}</small>
          <b>{isSample ? "Loại khỏi báo cáo" : o.posted ? cash(net(o,v.period)) : "Chưa ghi nhận"}</b>
          <p>{o.posted ? "Đã duyệt ngày "+dateVN(o.posted) : "Ghi nhận sau khi giao đủ và quản lý duyệt."}</p></div></div>
      </>}
      {tab===1 && <>
        <p><b>{roles[actors[o.stage]]}</b> · {advances[o.stage]}</p>
        <progress aria-label="Đã giao" value={o.delivered} max={o.qty}/>
        {o.steps.map((step,i)=><div className="wd-pair" key={i}>{step.done?<CheckCircle2 size={16}/>:<Clock3 size={16}/>}<span>{step.name} · {step.done?"Đã xong":"Chờ xử lý"}</span></div>)}
        {!o.steps.length && <small>Chưa có việc con.</small>}
        {events.map(r=><p key={r.id}>{r.name} · {r.status} · {r.results.filter(x=>!x.done&&!x.error).length} việc còn lại</p>)}
      </>}
      {tab===2 && <div className="wd-history">
        {o.trail.map((r,i)=><div key={i}><small>{dateVN(r.on)} · {who(r.by)}</small><p>{r.note}</p></div>)}
        {o.returns.map((r,i)=><div key={i}><small>{dateVN(r.on)} · Trả hàng</small><p>{r.note} · {cash(r.value)}</p></div>)}
        {task && <details><summary>Lịch sử báo giá · {task.id}</summary>{task.history.map((x,i)=><p key={i}>{x}</p>)}</details>}
      </div>}
      {!isSample && <button className="ts-btn wd-source" onClick={()=>nav({tab:"orders",view:o.id,q:"",metric:"",unit:""})}>
        Mở phiếu đơn hàng <ArrowRight size={16}/></button>}
    </section>
    {pending(o) ? <Simulate key={o.id+"-"+o.delivered} order={o}/> : <p className="wf-card">Đơn đã kết thúc. Mở phiếu để kiểm tra lịch sử xử lý.</p>}
  </div>;
}

function Projects(){
  const {s,b,v,nav,who,today,hit}=useDesk();
  const {admin,orders,tasks}=scope(s,b,v.role);
  const list=orders.filter(o=>hit([o.id,o.doc,o.name,o.quote,o.brand,o.showroom,o.dealer,who(o.sale),stages[o.stage]].join(" ")));
  const sample=admin && v.unit==="VK-026";
  const current=sample?example(today):v.unit?list.find(o=>o.id===v.unit):list[0];
  const task=tasks.find(t=>t.id===current?.quote.split(" · ")[0]);
  return <div className="wd-columns">
    <section className="wf-card wd-files">
      <h3><BookOpen size={18}/> Công trình ({list.length})</h3>
      <div className="ts-tools">
        <div className="ts-search">
          <input type="search" placeholder="Tên, mã, báo giá…" aria-label="Tìm công trình" value={v.q} onChange={e=>nav({q:e.target.value,unit:""})}/>
        </div>
      </div>
      {admin && <button className="wd-file wd-sample" aria-pressed={sample} onClick={()=>nav({unit:"VK-026",q:""})}>
        <span>Thử tình huống VK-026<small>12 bộ cửa · Đã nhận cọc</small></span><ScanLine size={18}/>
      </button>}
      <div className="wd-file-list">
        {list.map(o=><button key={o.id} className="wd-file" aria-pressed={o.id===current?.id} onClick={()=>nav({unit:o.id})}>
          <span><small>{o.id} · {stages[o.stage]}</small>{o.name}</span><ChevronRight size={16}/>
        </button>)}
        {!list.length && <Empty>Không có công trình phù hợp.</Empty>}
      </div>
    </section>
    {current ? <Profile key={current.id} order={current} task={task}/> : <section className="wf-card"><Empty>Không tìm thấy hồ sơ trong phạm vi xem.</Empty>
      <button className="ts-btn" onClick={()=>nav({unit:"",q:""})}>Về danh sách</button></section>}
  </div>;
}

const ticketId=(t:Ticket)=>t.group+"."+t.id;
function Dashboard({portable}:{portable:boolean}){
  const {s,b,v,nav,today,hit,admin}=useDesk();
  const [lens,focus]=useState<Lens>(admin ? v.role==="director"?"director":"manager" : "staff");
  const [message,say]=useState("");
  const pinKey="vk.workflow.pin.1."+v.role;
  const [pinned,pin]=useState<string>(()=>{try{return localStorage.getItem(pinKey)||""}catch{return ""}});
  const queue=work(s,b,v.role,lens,today);
  const groups=[queue,queue.filter(t=>t.due<today),queue.filter(t=>t.due===today),queue.filter(t=>t.priority)];
  const rows=groups[Number(v.metric)].filter(t=>hit([t.id,t.title,t.action,t.owner].join(" ")))
    .sort((a,b)=>Number(ticketId(b)===pinned)-Number(ticketId(a)===pinned));
  function open(t:Ticket){
    if(t.group==="staff"){
      window.location.assign((portable?"people.html":"/people")+"?view="+encodeURIComponent(t.id));return;
    }
    nav({tab:t.group==="order"?"projects":"list",unit:t.group==="order"?t.id:"",view:t.group==="task"?t.id:"",q:"",metric:""});
  }
  function toggle(t:Ticket){
    const next=ticketId(t)===pinned?"":ticketId(t);
    pin(next);
    try{localStorage.setItem(pinKey,next);say(next?"Đã ghim lên đầu":"Đã bỏ ghim")}catch{say("Tùy chọn chỉ giữ đến khi đóng trang.")}
  }
  return <>
    <div className="ts-between">
      <div className="ts-tools"><Find text="Tìm việc, công trình, bộ phận…"/></div>
      {admin && <label className="wd-role">Góc nhìn mẫu
        <select value={lens} onChange={e=>{focus(e.target.value as Lens);nav({q:"",metric:""});say("")}}>
          {(Object.keys(views) as Lens[]).filter(k=>k!=="staff").map(k=><option key={k} value={k}>{views[k]}</option>)}
        </select></label>}
    </div>
    <div className="wf-metrics">
      {[ListChecks,TriangleAlert,CalendarDays,CheckCircle2].map((Icon,i)=>
        <button key={i} aria-pressed={Number(v.metric)===i} onClick={()=>nav({metric:i===Number(v.metric)||!i?"":String(i)})}>
          <Icon size={20}/><span><small>{["Cần xử lý","Quá hạn","Đến hạn hôm nay","Chờ duyệt"][i]}</small>
            <b className="wf-number">{groups[i].length}</b></span>
        </button>)}
    </div>
    <div className="wd-columns wd-queue">
      <section className="wf-card">
        <div className="ts-between"><h2>Việc ưu tiên</h2><small role="status">{message||rows.length+" kết quả · Theo hạn"}</small></div>
        {rows.map(t=><div key={ticketId(t)} className="wd-ticket">
          <button className="wd-open" onClick={()=>open(t)}>
            <span><small>{t.id} · {t.owner}</small><b>{t.title}</b><span>{t.action}</span></span>
            <Pill tone={t.due<today?"red":t.due===today?"blue":"slate"}>{t.due<today?"Quá hạn · ":t.due===today?"Hôm nay · ":""}{dateVN(t.due).slice(0,5)}</Pill>
          </button>
          <button className="wd-pin" aria-label={(pinned===ticketId(t)?"Bỏ ghim ":"Ghim ")+t.title} aria-pressed={pinned===ticketId(t)} onClick={()=>toggle(t)}>
            {pinned===ticketId(t)?<PinOff size={16}/>:<Pin size={16}/>}
          </button>
        </div>)}
        {!rows.length && <Empty>Không có việc trong bộ lọc này.</Empty>}
      </section>
      <div className="wd-profile">
        <section className="wf-card">
          <h3><Users size={18}/> Phụ trách tiếp theo</h3>
          {Array.from(new Set(queue.map(t=>t.owner))).map(owner=><button key={owner} className="wd-total"
              onClick={()=>nav({q:v.q===owner?"":owner,metric:""})} aria-pressed={v.q===owner}>
              {owner}<b>{queue.filter(t=>t.owner===owner).length}</b></button>)}
          {!queue.length && <small>Chưa có việc cần xử lý.</small>}
        </section>
        <section className="wf-card">
          <h3>Lối tắt</h3>
          <button className="ts-btn" onClick={()=>nav({tab:"goals",unit:"",metric:"",q:""})}>Mục tiêu và KPI <ChevronRight size={16}/></button>
          {admin && <button className="ts-btn" onClick={()=>nav({tab:"projects",unit:"VK-026",q:"",metric:""})}>Thử tình huống VK-026 <ScanLine size={16}/></button>}
          <small>Dữ liệu giả định · {dateVN(today)}</small>
        </section>
      </div>
    </div>
  </>;
}

export function ProjectDesk({portable}:{portable:boolean}){
  const {v,nav,who,today}=useDesk();
  const project=v.tab==="projects";
  const Icon=project?FolderKanban:LayoutDashboard;
  return <div className="wf wd">
    <div className="wd-banner">
      <div>
        <div className="wd-kicker"><Icon size={17}/> WORKFLOW · DỮ LIỆU MẪU</div>
        <h1>{project?"Hồ sơ công trình":"Bàn làm việc"}</h1>
        <p>{project?"Báo giá, đơn hàng, bàn giao và lịch sử":who(v.role)+" · "+dateVN(today)}</p>
      </div>
      <button onClick={()=>nav({tab:project?"desk":"projects",unit:"",q:"",metric:"",view:""})}>
        {project?"Bàn làm việc":"Hồ sơ công trình"} <ArrowRight size={17}/>
      </button>
    </div>
    {project?<Projects/>:<Dashboard portable={portable}/>}
  </div>;
}
