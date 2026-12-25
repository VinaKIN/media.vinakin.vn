"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { qrPath } from "../../lib/group/qr";
import { auth, is, leave, message, moment, openPage } from "./client";
import { home } from "./logic";
import { positionNames, type Device, type Me, type Waiting } from "./types";

type Setup = { secret: string; uri: string };
export function Account() {
  const [data, setData] = useState<{ me: Me; devices: Device[]; waiting: Waiting }>();
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [busy, hold] = useState(false);
  const [setup, setSetup] = useState<Setup>();
  const [spare, setSpare] = useState<string[]>();

  const load = useCallback(
    () =>
      auth<{ me: Me; devices: Device[]; waiting: Waiting }>("me").then(setData, (e) => {
        if (is(e, "NO_SESSION")) openPage("/dang-nhap?ve=/tai-khoan");
        else setError(message(e));
      }),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);
  async function act(work: () => Promise<string | void>) {
    if (busy) return;
    hold(true);
    setError("");
    setDone("");
    try {
      setDone((await work()) ?? "");
    } catch (e) {
      setError(message(e));
    } finally {
      hold(false);
    }
  }
  const finish = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get("code")).trim();
    void act(async () => {
      setSpare((await auth<{ recovery: string[] }>("factor-on", { code })).recovery);
      setSetup(undefined);
      await load();
    });
  };
  if (!data)
    return error ? (
      <p className="id-error" role="alert">
        {error}
      </p>
    ) : (
      <p role="status">Đang tải…</p>
    );
  const { me, devices, waiting } = data;
  const count = (role: Me["role"]) => waiting.find((x) => x.role === role)?.n;
  const needs = me.role === "admin" || me.role === "director";
  const picture = setup && qrPath(setup.uri);
  return (
    <>
      <p role="alert" className="id-error" hidden={!error}>
        {error}
      </p>
      <p role="status" className="id-done" hidden={!done}>
        {done}
      </p>
      {me.roles.length > 1 && (
        <section>
          <h2>Vai trò đang dùng</h2>
          <p>Mỗi lúc dùng một vai trò. Đổi vai trò thì trang được mở lại.</p>
          <div className="id-row">
            {me.roles.map((role) => (
              <button
                key={role}
                type="button"
                className="id-second"
                aria-pressed={role === me.role}
                disabled={busy || role === me.role}
                onClick={() =>
                  void act(async () => {
                    await auth("role", { role });
                    openPage(home);
                  })
                }
              >
                {positionNames[role]}
                {!!count(role) && " (" + count(role) + " việc chờ)"}
              </button>
            ))}
          </div>
        </section>
      )}
      {needs && (
        <section>
          <h2>Mã 6 số</h2>
          {spare ? (
            <>
              <p>
                <b>Cất 8 mã dự phòng này vào két.</b> Mỗi mã dùng một lần khi mất điện thoại. Trang chỉ hiện một lần.
              </p>
              <ol className="id-codes">
                {spare.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ol>
              <button type="button" className="id-second" onClick={() => setSpare(undefined)}>
                Tôi đã cất mã
              </button>
            </>
          ) : me.factor ? (
            <p>Đã cài. Mỗi lần xác nhận có hiệu lực 10 phút. Đổi điện thoại thì nhờ quản trị còn lại đặt lại.</p>
          ) : setup ? (
            <form onSubmit={finish} className="id-setup">
              <svg viewBox={`0 0 ${picture!.size} ${picture!.size}`} role="img" aria-label="Mã QR để cài ứng dụng xác thực">
                <rect width="100%" height="100%" fill="#fff" />
                <path d={picture!.path} fill="#000" />
              </svg>
              <div>
                <p>Mở ứng dụng xác thực trên điện thoại, chọn thêm tài khoản rồi quét mã. Không quét được thì nhập khóa này:</p>
                <p className="id-secret">{setup.secret.match(/.{1,4}/g)!.join(" ")}</p>
                <label>
                  Mã 6 số đang hiện
                  <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus />
                </label>
                <button disabled={busy}>Xác nhận</button>
              </div>
            </form>
          ) : (
            <>
              <p>Cần để xác nhận trước khi đổi quyền hoặc kết nối. Cài một lần trên điện thoại.</p>
              <button type="button" disabled={busy} onClick={() => void act(async () => setSetup(await auth<Setup>("factor", {})))}>
                Cài mã 6 số
              </button>
            </>
          )}
        </section>
      )}
      <section>
        <h2>Các máy đang đăng nhập</h2>
        <ul className="id-list">
          {devices.map((x) => (
            <li key={x.sid}>
              <span>
                <b>{x.device}</b>
                {x.here && " · máy này"}
                <small>
                  Đăng nhập {moment(x.created)} · dùng lần cuối {moment(x.seen)}
                </small>
              </span>
              {!x.here && (
                <button
                  type="button"
                  className="id-second"
                  disabled={busy}
                  aria-label={"Đăng xuất máy " + x.device + " đăng nhập " + moment(x.created)}
                  onClick={() =>
                    void act(async () => {
                      await auth("logout", { sid: x.sid });
                      await load();
                      return "Đã đăng xuất máy đó.";
                    })
                  }
                >
                  Đăng xuất
                </button>
              )}
            </li>
          ))}
        </ul>
        <div className="id-row">
          <button type="button" className="id-second" disabled={busy} onClick={() => void leave()}>
            Đăng xuất máy này
          </button>
          <button
            type="button"
            className="id-second"
            disabled={busy}
            onClick={() =>
              void act(async () => {
                await auth("logout", { all: true });
                openPage("/dang-nhap");
              })
            }
          >
            Đăng xuất mọi máy
          </button>
        </div>
      </section>
    </>
  );
}
