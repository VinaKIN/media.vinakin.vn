import { hushed, sizes, walls } from "../../../lib/group/chat-prefs";
import { buzz, canBuzz, ring } from "./alerts";
import { saveDevice, useDevice } from "./store";

// How Chat looks and sounds on this device. Nobody else is affected.
export function Look() {
  const d = useDevice(),
    hush = (next: Partial<typeof d.hush>) =>
      saveDevice((x) => ({ ...x, hush: { ...x.hush, ...next } }));
  return (
    <div className="cr-look">
      <h3>Cỡ chữ tin nhắn</h3>
      <div className="cr-choice" role="group" aria-label="Cỡ chữ tin nhắn">
        {sizes.map((s) => (
          <button
            type="button"
            key={s.id}
            aria-pressed={d.size === s.id}
            onClick={() => saveDevice((x) => ({ ...x, size: s.id }))}
          >
            {s.name}
          </button>
        ))}
      </div>
      <h3>Hình nền phòng chat</h3>
      <div className="cr-walls" role="group" aria-label="Hình nền phòng chat">
        {walls.map((w) => (
          <button
            type="button"
            key={w.id}
            aria-pressed={d.wall === w.id}
            onClick={() => saveDevice((x) => ({ ...x, wall: w.id }))}
          >
            <i className={"cr-paper cr-paper-" + w.id} />
            {w.name}
          </button>
        ))}
      </div>
      <h3>Khi có tin mới</h3>
      <label className="cr-check">
        <input
          type="checkbox"
          checked={d.sound}
          onChange={(e) => {
            const sound = e.target.checked;
            saveDevice((x) => ({ ...x, sound }));
            if (sound) ring();
          }}
        />
        Âm báo
      </label>
      {canBuzz() ? (
        <label className="cr-check">
          <input
            type="checkbox"
            checked={d.buzz}
            onChange={(e) => {
              const on = e.target.checked;
              saveDevice((x) => ({ ...x, buzz: on }));
              if (on) buzz();
            }}
          />
          Rung
        </label>
      ) : (
        <p className="cr-hint">Trình duyệt này không hỗ trợ rung.</p>
      )}
      <label className="cr-check">
        <input
          type="checkbox"
          checked={d.hush.on}
          onChange={(e) => hush({ on: e.target.checked })}
        />
        Giờ yên lặng: không kêu, không rung
      </label>
      {d.hush.on && (
        <div className="cr-two cr-hours">
          {(["from", "to"] as const).map((k) => (
            <label key={k}>
              {k === "from" ? "Từ" : "Đến"}
              <input
                type="time"
                value={d.hush[k]}
                onChange={(e) =>
                  e.target.value && hush({ [k]: e.target.value })
                }
              />
            </label>
          ))}
          {hushed(d.hush, new Date().toISOString()) && (
            <small>Đang trong giờ yên lặng.</small>
          )}
        </div>
      )}
      <h3>Khi soạn tin</h3>
      <label className="cr-check">
        <input
          type="checkbox"
          checked={d.hints}
          onChange={(e) => {
            const hints = e.target.checked;
            saveDevice((x) => ({ ...x, hints }));
          }}
        />
        Gợi ý câu trả lời
      </label>
      <small>
        Chỉ áp dụng cho máy này. Âm báo và rung chỉ có khi đang mở Chat; khi đã
        đóng trang thì không báo được.
      </small>
    </div>
  );
}
