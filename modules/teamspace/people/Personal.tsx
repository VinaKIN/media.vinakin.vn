import { useState } from "react";
import {
  ArrowUpRight,
  Check,
  Clock,
  IdCard,
  ShieldCheck,
  UserRoundPen,
  FileUp,
  ImagePlus,
} from "lucide-react";
import {
  PersonImage,
  pinPerson,
  usePinned,
  refreshPerson,
} from "../../../shared/ui/PersonImage";
import { readDraft } from "./Assist";
import { type Row, distance } from "../logic/directory";
import { photoOf } from "../logic/personal";
import { dt, useDesk, Empty } from "./Desk";
import { MyCard } from "./ContactCard";
import { PhotoAction, Face, BatchPhotos } from "./Photos";
import { ContactSummary } from "./IntakeFields";
const editable = {
  phone: "Số điện thoại",
  personalEmail: "Email cá nhân",
  address: "Địa chỉ hiện tại",
  permanentAddress: "Địa chỉ thường trú",
  emergencyName: "Người liên hệ khẩn cấp",
  emergencyPhone: "Số điện thoại khẩn cấp",
  relationship: "Quan hệ",
};
const items = Object.entries(editable);
const about = [
  ["skills", "Kỹ năng"],
  ["languages", "Ngoại ngữ"],
  ["interests", "Sở thích"],
] as const;
function Changes({ p }: { p: Row }) {
  const { save, editor } = useDesk(),
    requests = p.info.personal?.changes ?? [],
    pending = requests.some((x) => x.status === "Chờ duyệt");
  const [reason, note] = useState("");
  return (
    <section className="pp-box pc-studio">
      <h3>
        <ShieldCheck size={17} /> Điều chỉnh thông tin liên hệ
      </h3>
      {!editor && !pending && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget,
              fd = new FormData(form);
            const values = Object.fromEntries(
              items
                .map(([k]) => [k, String(fd.get(k) ?? "").trim()])
                .filter(([, v]) => !!v),
            );
            if (await save(p.id, { kind: "suggestContact", values }))
              form.reset();
          }}
        >
          <p>
            Chỉ nhập mục cần thay đổi. Giá trị hiện tại giữ nguyên đến khi Nhân
            sự xác minh.
          </p>
          <div className="pc-fields">
            {items.map(([k, label]) => (
              <label key={k}>
                {label}
                <input
                  name={k}
                  type={k === "personalEmail" ? "email" : "text"}
                  maxLength={100}
                  placeholder={p.info.details?.[k] || "Chưa có"}
                />
              </label>
            ))}
          </div>
          <button className="ts-btn ts-main">Gửi đề nghị xác minh</button>
        </form>
      )}
      {editor && !requests.length && (
        <p>Nhân viên chưa gửi đề nghị thay đổi.</p>
      )}
      {requests.map((x, index) => (
        <article key={x.at} className="pc-request">
          <b>{x.status}</b> · {new Date(x.at).toLocaleString("vi-VN")}
          {items
            .filter(([k]) => Object.hasOwn(x.values, k))
            .map(([k, t]) => (
              <p key={k}>
                {t} · {x.before[k as keyof typeof editable] || "Chưa có"} →{" "}
                <b>{x.values[k as keyof typeof editable]}</b>
              </p>
            ))}
          {x.reason && <p>{x.reason}</p>}
          {editor && x.status === "Chờ duyệt" && (
            <>
              <label>
                Ghi nhận đối chiếu hoặc lý do trả lại
                <input
                  value={reason}
                  maxLength={100}
                  onChange={(e) => note(e.target.value)}
                />
              </label>
              <div className="pp-bar">
                {[true, false].map((approve) => (
                  <button
                    key={String(approve)}
                    className={"ts-btn" + (approve ? " ts-main" : "")}
                    disabled={!reason.trim()}
                    onClick={async () => {
                      if (
                        await save(p.id, {
                          kind: "reviewContact",
                          index,
                          approve,
                          reason,
                        })
                      )
                        note("");
                    }}
                  >
                    {approve ? "Đã xác minh · Duyệt" : "Trả lại"}
                  </button>
                ))}
              </div>
            </>
          )}
        </article>
      ))}
    </section>
  );
}
function Introduction({ p }: { p: Row }) {
  const { save, editor } = useDesk(),
    a = p.info.personal?.about;
  const [data, set] = useState({
      skills: a?.skills ?? "",
      languages: a?.languages ?? "",
      interests: a?.interests ?? "",
    }),
    [busy, wait] = useState(false),
    [tip, say] = useState("");
  if (editor)
    return (
      <section className="pp-box pc-studio">
        <h3>Giới thiệu & năng lực</h3>
        <p>{a?.bio || "Nhân viên chưa cập nhật giới thiệu."}</p>
        {about.map(([k, label]) => (
          <p key={k}>
            {label} · {a?.[k] || "Chưa khai"}
          </p>
        ))}
      </section>
    );
  return (
    <form
      className="pp-box pc-studio"
      onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        if (
          await save(p.id, {
            kind: "about",
            value: {
              ...data,
              bio: String(fd.get("bio") ?? ""),
              listed: fd.has("listed"),
              birthday: fd.has("birthday"),
              anniversary: fd.has("anniversary"),
            },
          })
        )
          say("Đã lưu giới thiệu");
      }}
    >
      <h3>
        <UserRoundPen size={18} /> Giới thiệu & năng lực
      </h3>
      <label>
        Giới thiệu bản thân
        <textarea
          maxLength={500}
          rows={3}
          name="bio"
          defaultValue={a?.bio}
          placeholder="Lĩnh vực phụ trách và thế mạnh của bạn…"
        />
      </label>
      {about.map(([k, label]) => (
        <label key={k}>
          {label}
          <input
            name={k}
            maxLength={100}
            value={data[k]}
            onChange={(e) => set({ ...data, [k]: e.target.value })}
          />
        </label>
      ))}
      <details>
        <summary>
          <FileUp size={17} /> Gợi ý điền từ tài liệu
        </summary>
        <p>
          Đọc cục bộ TXT, DOCX, CSV hoặc XLSX có từng dòng như “Kỹ năng · CAD”.
          Chỉ điền vào ô trống để bạn kiểm tra. AI và đọc ảnh chưa kích hoạt.
        </p>
        <input
          type="file"
          disabled={busy}
          aria-label="Đọc tài liệu năng lực"
          accept=".txt,.csv,.xlsx,.docx"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            wait(true);
            try {
              const rows = (await readDraft(file)).split(/\r?\n/);
              const hints: Partial<typeof data> = {};
              for (const [k, label] of about) {
                const value = rows
                  .map((row) =>
                    new RegExp("^\\s*" + label + "\\s*[:·-]\\s*(.+)$", "i")
                      .exec(row)?.[1]
                      ?.trim(),
                  )
                  .find(Boolean);
                if (
                  value &&
                  value.length <= 100 &&
                  !/\d{7}|@|CCCD|ngân hàng|lương/i.test(value)
                )
                  hints[k] = value;
              }
              set((old) => ({
                ...old,
                ...Object.fromEntries(
                  Object.entries(hints).filter(
                    ([k]) => !old[k as keyof typeof old],
                  ),
                ),
              }));
              say(
                Object.keys(hints).length
                  ? "Kiểm tra gợi ý trước khi lưu. Ô đã có dữ liệu được giữ nguyên."
                  : "Không tìm thấy trường phù hợp.",
              );
            } catch {
              say(
                "Không đọc được tài liệu. Hãy kiểm tra định dạng và dung lượng.",
              );
            } finally {
              wait(false);
            }
          }}
        />
      </details>
      <label className="pp-check">
        <input type="checkbox" name="listed" defaultChecked={a?.listed} /> Hiện
        tên, avatar, chức danh, đơn vị, chi nhánh, kỹ năng, ngoại ngữ và liên hệ
        công việc trong danh bạ
      </label>
      <div className="pp-bar">
        <label className="pp-check">
          <input type="checkbox" name="birthday" defaultChecked={a?.birthday} />{" "}
          Hiện ngày sinh, ẩn năm
        </label>
        <label className="pp-check">
          <input
            type="checkbox"
            name="anniversary"
            defaultChecked={a?.anniversary}
          />{" "}
          Hiện ngày kỷ niệm vào làm
        </label>
      </div>
      <small>Hai mốc ngày chỉ hiển thị khi có tên trong danh bạ.</small>
      <button className="ts-btn ts-main" disabled={busy}>
        Lưu giới thiệu
      </button>
      <span role="status">{tip}</span>
    </form>
  );
}
function PersonalView({ p }: { p: Row }) {
  const { today, editor, open, go, demo, message } = useDesk(),
    pinned = usePinned(),
    [card, show] = useState(false);
  const profile = p.info,
    images = profile.personal?.images ?? [],
    projects = images
      .filter((x) => x.slot === "project")
      .slice()
      .reverse();
  const tasks = [
    !photoOf(p, "avatar") && "Ảnh đại diện",
    !profile.personal?.about?.bio && "Giới thiệu",
    !profile.personal?.about?.skills && "Kỹ năng",
    !profile.details?.phone && "Điện thoại",
    !profile.details?.workEmail && "Email cơ quan",
    !profile.details?.emergencyPhone && "Liên hệ khẩn cấp",
    !!p.missing.length && "Giấy tờ",
  ];
  const missing = tasks.filter(Boolean),
    score = Math.round((100 * (tasks.length - missing.length)) / tasks.length);
  const notices =
    profile.requests?.filter((x) => x.state !== "Đã xác minh") ?? [];
  const calendar = [
    { day: p.joined, label: "Tiếp nhận" },
    ...profile.orders.map((x) => ({
      day: x.on,
      label: x.kind + " · " + x.to.department,
    })),
    ...profile.courses.map((x) => ({ day: x.issued, label: x.name })),
    ...profile.contracts.map((x) => ({
      day: x.on,
      label: "Hợp đồng · " + x.kind,
    })),
  ].sort((a, b) => b.day.localeCompare(a.day));
  const key = photoOf(p, "avatar")?.file.key;
  return (
    <div className="pc-personal">
      <section className="pc-hero">
        <div className="pc-cover">
          <PersonImage token={photoOf(p, "cover")?.file.key} />
        </div>
        <div className="pc-top">
          <Face p={p} />
          <div>
            <small>VINAKIN &nbsp; / &nbsp; {p.id}</small>
            <h2>{p.name}</h2>
            <p>
              {p.title} · {p.department} · {p.branch}
            </p>
          </div>
        </div>
        <div className="pp-bar">
          <PhotoAction p={p} slot="avatar" />
          <PhotoAction p={p} slot="cover" />
          <button className="ts-btn" onClick={() => show(true)}>
            <IdCard size={17} /> Danh thiếp
          </button>
          <button className="ts-btn" onClick={() => open(p.id)}>
            Hồ sơ đầy đủ <ArrowUpRight size={15} />
          </button>
          {!editor && !demo && (
            <button
              className="ts-btn"
              onClick={() => {
                try {
                  pinPerson(pinned === p.id ? "" : p.id);
                  if (pinned !== p.id)
                    refreshPerson(
                      p.id,
                      key ?? "",
                      p.active,
                      !!p.info.personal?.about?.listed,
                    );
                  message(
                    pinned === p.id
                      ? "Đã bỏ ghim"
                      : "Đã ghim hồ sơ vào menu chín ô",
                  );
                } catch {
                  message("Trình duyệt đang chặn lưu lựa chọn.");
                }
              }}
            >
              {pinned === p.id ? "Bỏ ghim hồ sơ" : "Ghim vào menu ứng dụng"}
            </button>
          )}
          {editor && p.active && (
            <button
              className="ts-btn"
              onClick={() => go({ tab: "personal", role: p.id })}
            >
              Thử vai nhân viên
            </button>
          )}
        </div>
      </section>
      {card && <MyCard p={p} close={() => show(false)} />}
      <div className="pc-columns">
        <div className="pc-flow">
          <Introduction p={p} />
          <section className="pp-box pc-studio">
            <div className="pp-bar">
              <h3>
                <ImagePlus size={18} /> Portfolio · {projects.length}
              </h3>
              <PhotoAction p={p} slot="project" />
            </div>
            {!projects.length && (
              <p>
                Thêm ảnh và tên công trình, dự án hoặc thành tích. Chỉ nhân viên
                và Nhân sự xem được.
              </p>
            )}
            <div className="pc-projects">
              {projects.map((x) => (
                <article key={x.file.key}>
                  <div>
                    <PersonImage token={x.file.key}>
                      Ảnh không còn trên máy
                    </PersonImage>
                  </div>
                  <b>{x.caption}</b>
                  <small>{new Date(x.at).toLocaleDateString("vi-VN")}</small>
                </article>
              ))}
            </div>
          </section>
          <Changes p={p} />
          <ContactSummary p={p} />
        </div>
        <aside className="pc-flow">
          <section className="pp-box pc-studio">
            <h3>Hoàn thiện hồ sơ · {score}%</h3>
            <progress value={score} max={100} aria-label="Mức hoàn thiện" />
            <p>
              {missing.length
                ? "Cần bổ sung " + missing.join(", ")
                : "Đã đủ các mục theo dõi."}
            </p>
            <button
              className="pp-link"
              onClick={() => go({ tab: "messages", person: p.id })}
            >
              Trao đổi và nộp tài liệu · {notices.length} đang mở
            </button>
            {notices.map((x) => (
              <p key={x.item}>
                {x.item} · {x.state} {x.due && " · Hạn " + dt(x.due)}
              </p>
            ))}
            {p.contract?.end && <p>Hợp đồng đến {dt(p.contract.end)}</p>}
            {profile.courses
              .filter((c) => c.end)
              .map((c, i) => (
                <button
                  className="pp-link"
                  key={i}
                  onClick={() => open(p.id, 6)}
                >
                  {c.name} · {distance(today, c.end) < 0 ? "Đã hết hạn" : "Hạn"}{" "}
                  {dt(c.end)}
                </button>
              ))}
          </section>
          <section className="pp-box pc-studio">
            <h3>Ảnh hồ sơ chính thức</h3>
            <div className="pc-official">
              <PersonImage token={photoOf(p, "official")?.file.key}>
                Chưa có ảnh
              </PersonImage>
            </div>
            <small>
              Nhân sự quản lý riêng. Không dùng làm avatar hoặc danh thiếp.
            </small>
            <PhotoAction p={p} slot="official" />
          </section>
          <section className="pp-box pc-studio">
            <h3>
              <Clock size={17} /> Quá trình công tác
            </h3>
            {calendar.map((e, i) => (
              <div className="pc-point" key={i}>
                <small>{dt(e.day)}</small>
                <b>{e.label}</b>
              </div>
            ))}
            <button className="pp-link" onClick={() => open(p.id, 8)}>
              Xem nhật ký hồ sơ
            </button>
          </section>
        </aside>
      </div>
    </div>
  );
}
export function Personal() {
  const { rows, editor, params, go } = useDesk();
  const id = params.get("person"),
    p = editor && id ? rows.find((x) => x.id === id) : rows[0];
  const waiting = rows.filter((x) =>
    x.info.personal?.changes.some((c) => c.status === "Chờ duyệt"),
  );
  return (
    <div className="pc-flow">
      {editor && (
        <>
          <div className="pp-box pp-bar">
            <label>
              Chọn hồ sơ{" "}
              <select
                aria-label="Chọn hồ sơ cá nhân"
                value={p?.id ?? ""}
                onChange={(e) => go({ person: e.target.value })}
              >
                {rows.map((x) => (
                  <option value={x.id} key={x.id}>
                    {x.id} · {x.name}
                  </option>
                ))}
              </select>
            </label>
            <b>
              <Check size={15} /> {waiting.length} chờ duyệt
            </b>
            {waiting.map((x) => (
              <button
                className="pp-chip"
                key={x.id}
                onClick={() => go({ person: x.id })}
              >
                {x.name}
              </button>
            ))}
          </div>
          <BatchPhotos />
        </>
      )}
      <small>
        Chỉ dùng ảnh và thông tin giả định trong bản thử. Dữ liệu được lưu ở
        trình duyệt này.
      </small>
      {p ? (
        <PersonalView key={p.id + String(editor)} p={p} />
      ) : (
        <Empty>Không tìm thấy hồ sơ.</Empty>
      )}
    </div>
  );
}
