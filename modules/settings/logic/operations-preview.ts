// Rules for the local V5 simulation. Never a server credential.
import type { Tier } from "./levels";
export { levels } from "./levels";
type BusinessTier = Exclude<Tier, "operator">;
type Row = {ops:string;scope:number;metrics:string[]};
type Person = {id:string;team:string};
type Grant = {team:string;apps:number[];end:string;revoked?:boolean};
type Custody = {owner:string;backup:string;rev:number};

export const maxViewScope = { board: 3, department: 2, employee: 0 } as const;

// Technical profiles are intentionally outside the business tiers.
export function tierOptions(base: string): BusinessTier[] {
  if (base === "director") return ["board"];
  if (base === "manager") return ["department"];
  if (base === "sale") return ["employee"];
  if (["finance", "stock", "hr"].includes(base)) return ["department", "employee"];
  if (["marketing", "tech", "buy"].includes(base)) return ["employee", "department"];
  return [];
}

export function roleTier(base: string, requested?: Tier) {
  const allowed = tierOptions(base);
  if (requested === undefined) return allowed[0];
  if (requested === "operator" || !allowed.includes(requested)) throw Error("Cấp không phù hợp với vai trò gốc.");
  return requested;
}

export function validView(row: Row, tier: BusinessTier, metrics: string[]): boolean {
  return Object.hasOwn(maxViewScope, tier) && !!row && ["", "0", "1", "01"].includes(row.ops)
    && Number.isInteger(row.scope) && row.scope >= 0 && row.scope <= maxViewScope[tier]
    && Array.isArray(row.metrics) && row.metrics.every(m => metrics.includes(m))
    && new Set(row.metrics).size === row.metrics.length
    && row.ops.includes("0") === (row.metrics.length > 0);
}

// Keep the original grants intact. Viewing fewer fields must never expose a full export.
export function tierView(row: Row, tier: BusinessTier, cap?: Row): Row {
  const none = {ops:"", scope:0, metrics:[]};
  if (!Object.hasOwn(maxViewScope, tier)) return none;
  const scope = Math.min(row.scope, maxViewScope[tier], cap?.scope ?? 3);
  if (!cap) return {...row, scope};
  const details = row.ops.includes("1") && cap.ops.includes("1");
  const metrics = row.ops.includes("0") && cap.ops.includes("0")
    ? row.metrics.filter(m => cap.metrics.includes(m)) : [];
  if (!details && !metrics.length) return none;
  const ops = [...row.ops].filter(op => {
    if (op === "0") return metrics.length > 0;
    if (op === "5" && (metrics.length !== row.metrics.length || scope !== row.scope)) return false;
    return details;
  }).join("");
  return {ops, scope, metrics};
}

export function restrictRow(row: Row, ...limits: (Row | undefined)[]): Row {
  let {ops,scope,metrics}=row;
  for (const cap of limits) {
    if (!cap) continue;
    ops=[...ops].filter(n=>cap.ops.includes(n)).join("");
    scope=Math.min(scope,cap.scope);
    metrics=metrics.filter(m=>cap.metrics.includes(m));
  }
  if (!/[01]/.test(ops)) return {ops:"",scope:0,metrics:[]};
  return {ops,scope,metrics:ops.includes("0") ? metrics.slice() : []};
}

export function privilegedRow(i:number, owner:boolean, metrics:string[]): Row {
  const setup=i===12||i===13;
  const ops=owner ? (setup?"0123456":"015") : (setup?"01":"");
  return {ops,scope:ops?3:0,metrics:ops ? metrics.slice():[]};
}

export function assignable(actor:Person,target:Person,d:Grant|undefined,app:number,limit:string,ops:string,today:string) {
  return !!d && !d.revoked && d.end>=today && actor.id!==target.id &&
    d.team===actor.team && d.team===target.team && d.apps.includes(app) &&
    [...ops].every(op=>limit.includes(op));
}

export function sensitive(type:string,bases:string[]) {
  return ["owner","root","delegate","mandate","zone"].includes(type) ||
    bases.some(b=>["admin","director","manager","finance","hr"].includes(b));
}

// Changing the display order never changes parentage or grants.
export function moveItem<T>(list:T[],from:number,to:number):T[] {
  if (![from,to].every(n=>Number.isInteger(n)&&n>=0&&n<list.length)) throw Error("Vị trí không hợp lệ.");
  const next=list.slice();
  next.splice(to,0,next.splice(from,1)[0]);
  return next;
}

export function handover(state:Custody,author:string,target:string,reviewer:string,expected:number):Custody {
  if(state.rev!==expected || !target || target===state.owner || !reviewer ||
      [state.owner,target,author].includes(reviewer) ||
      (author!==state.owner && !(author===state.backup && author===target))) {
    throw Error("Cần đúng người giữ quyền và người duyệt độc lập.");
  }
  return {owner:target,backup:state.owner,rev:state.rev+1};
}
