import { useState } from "react";
import { Camera, Pencil, Trash2, Users, RotateCcw } from "lucide-react";
import { Drawer } from "../Forms";
import type { Row } from "../logic/directory";
import { latestProof } from "../logic/readiness";
import { circleList } from "../logic/groups";
import { photoOf } from "../logic/personal";
import { PersonImage } from "../../../shared/ui/PersonImage";
import { useDesk, initials } from "./Desk";
import { PhotoEdit } from "./Photos";

export function Supervisor({ p, open }: { p: Row; open: () => void }) {
  const { rows, d } = useDesk();
  const links = d.partners?.[p.id] ?? [];
  const leader = rows.find((x) => x.id === p.manager && x.active);
  const peers = rows.filter(
    (x) => x.active && links.includes(x.id) && x.id !== p.manager,
  );
  const contacts = leader ? [leader, ...peers] : peers;
  return (
    <button
      type="button"
      className="vk-boss"
      onClick={(e) => {
        e.stopPropagation();
        open();
      }}
      aria-label={"Quản lý của " + p.name}
      title={contacts.map((x) => x.name).join(" · ")}
    >
      {contacts.length > 0 && (
        <span className="vk-portraits">
          {contacts.slice(0, 2).map((x) => (
            <span className="pp-avatar" key={x.id}>
              <PersonImage token={photoOf(x, "avatar")?.file.key}>
                {initials(x.name)}
              </PersonImage>
            </span>
          ))}
        </span>
      )}
      <span>
        {leader?.name || "Chưa chỉ định"}
        {!!peers.length && <small>+{peers.length} phối hợp</small>}
      </span>
    </button>
  );
}
export type StaffTool =
  { person: Row; mode: "teams" | "archive" | "photo" } | { mode: "bin" };
export function StaffDrawer({
  tool,
  close,
}: {
  tool: StaffTool;
  close: () => void;
}) {
  const { rows, d, editor, go, save, error } = useDesk();
  const person = "person" in tool ? tool.person : null;
  const circles = circleList(d);
  const initial = circles
    .filter((g) => person && g.members.includes(person.id))
    .map((g) => g.id);
  const [ids, set] = useState(initial),
    [reason, explain] = useState("");
  const changed =
    initial.length !== ids.length || initial.some((id) => !ids.includes(id));
  if (!editor) return null;
  if (tool.mode === "bin")
    return (
      <Drawer
        title="Thùng rác nhân sự"
        close={close}
        dirty={false}
        error={error}
      >
        <div className="ts-body nm-body">
          <p>
            Hồ sơ đã rời danh sách nhân sự. Lịch sử công, lương và hợp đồng được
            giữ nguyên.
          </p>
          {!d.rosterBin?.length && <p>Chưa có hồ sơ đã xóa.</p>}
          {d.rosterBin?.map((x) => (
            <div className="pp-bar" key={x.id}>
              <span>
                {rows.find((r) => r.id === x.id)?.name}
                <small>{x.reason}</small>
              </span>
              <button
                className="ts-btn"
                onClick={async () => {
                  if (await save(x.id, { kind: "restoreProfile" })) close();
                }}
              >
                <RotateCcw size={15} />
                Khôi phục
              </button>
            </div>
          ))}
        </div>
      </Drawer>
    );
  const p = tool.person;
  if (tool.mode === "photo")
    return <PhotoEdit p={p} slot="avatar" close={close} />;
  const remove = tool.mode === "archive";
  return (
    <Drawer
      title={remove ? "Xóa nhân sự" : "Sắp xếp nhóm"}
      close={close}
      dirty={changed || !!reason}
      error={error}
    >
      <div className="ts-body nm-body">
        <div className="pp-bar">
          <span className="pp-avatar">
            <PersonImage token={photoOf(p, "avatar")?.file.key}>
              {initials(p.name)}
            </PersonImage>
          </span>
          <b>{p.name}</b>
        </div>
        {remove ? (
          <>
            <p>
              Chuyển hồ sơ vào Thùng rác và rút khỏi các nhóm. Giữ lịch sử công,
              lương và hợp đồng. Thao tác này không thay quyết định nghỉ việc.
            </p>
            <label>
              Lý do xóa
              <input
                value={reason}
                onChange={(e) => explain(e.target.value)}
                maxLength={120}
              />
            </label>
            <button
              className="ts-btn vk-alert"
              disabled={!reason.trim()}
              onClick={async () => {
                if (await save(p.id, { kind: "archiveProfile", reason }))
                  close();
              }}
            >
              <Trash2 size={16} />
              Xác nhận xóa
            </button>
          </>
        ) : (
          <>
            <div className="pp-bar">
              Đã chọn {ids.length} nhóm{" "}
              <button
                className="pp-link"
                disabled={changed}
                onClick={() => {
                  close();
                  go({ tab: "groups" });
                }}
              >
                Quản lý nhóm
              </button>
            </div>
            <div className="vk-pick">
              {circles.map((g) => (
                <label key={g.id}>
                  <input
                    type="checkbox"
                    checked={ids.includes(g.id)}
                    disabled={g.lead === p.id || g.delegated}
                    onChange={(e) =>
                      set(
                        e.target.checked
                          ? [...ids, g.id]
                          : ids.filter((i) => i !== g.id),
                      )
                    }
                  />
                  <span>
                    {g.name}
                    {(g.lead === p.id || g.delegated) && (
                      <small>
                        {g.lead === p.id ? "Trưởng nhóm" : "Đã ủy quyền"} · sửa
                        tại Quản lý nhóm
                      </small>
                    )}
                  </span>
                </label>
              ))}
            </div>
            <button
              className="ts-btn ts-main"
              disabled={!changed}
              onClick={async () => {
                if (await save(p.id, { kind: "sortTeams", groups: ids }))
                  close();
              }}
            >
              Lưu nhóm
            </button>
          </>
        )}
      </div>
    </Drawer>
  );
}
export function StaffActions({
  p,
  show,
  peek,
}: {
  p: Row;
  show: (x: StaffTool) => void;
  peek: () => void;
}) {
  const { editor, edit } = useDesk();
  return (
    <div className="vk-staff-actions" onClick={(e) => e.stopPropagation()}>
      {editor && (
        <>
          <button
            className="pp-link"
            aria-label={"Sửa " + p.name}
            title="Sửa thông tin"
            onClick={() => edit({ id: p.id, action: "edit" })}
          >
            <Pencil size={15} />
          </button>
          {!p.left && !photoOf(p, "avatar") && (
            <button
              className="pp-link"
              aria-label={"Thêm ảnh " + p.name}
              title="Thêm ảnh đại diện"
              onClick={() => show({ mode: "photo", person: p })}
            >
              <Camera size={16} />
            </button>
          )}
          <button
            className="pp-link"
            aria-label={"Xóa " + p.name}
            title="Xóa khỏi danh sách"
            onClick={() => show({ mode: "archive", person: p })}
          >
            <Trash2 size={15} />
          </button>
        </>
      )}
      <button
        className="pp-link"
        aria-label={"Chi tiết " + p.name}
        onClick={peek}
      >
        •••
      </button>
    </div>
  );
}
export function ReviewState({p}:{p:Row}){
  const {d,open}=useDesk();
  const n=d.docs.filter(item=>latestProof(p,item)).length;
  return <button className="pp-link" title={p.status+" · "+n+"/"+d.docs.length+" giấy tờ đã xác minh"} onClick={e=>{e.stopPropagation();open(p.id,4)}}>
    <span className={"pp-badge "+(p.left?"inactive":n&&n===d.docs.length?"good":"warn")}>{p.left?p.status:!p.active?p.status:n&&n===d.docs.length?"Đã xác minh":n?"Đã xác minh "+n+"/"+d.docs.length:"Chờ xác minh"}</span>
  </button>
}
export function GroupLink({
  p,
  show,
}: {
  p: Row;
  show: (x: StaffTool) => void;
}) {
  const { editor, open } = useDesk();
  return editor && !p.left ? (
    <button
      className="pp-link vk-sort"
      onClick={(e) => {
        e.stopPropagation();
        if (p.active) show({ mode: "teams", person: p });
        else open(p.id);
      }}
    >
      {p.active ? (
        <>
          <Users size={14} />
          Xếp nhóm
        </>
      ) : (
        "Mở hồ sơ"
      )}
    </button>
  ) : null;
}
