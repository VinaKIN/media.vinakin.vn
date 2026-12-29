import { useState } from "react";
import { download } from "../../teamspace/Forms";
import type { Desk } from "./ledger";
import { profiles, profilesSheet } from "./profiles";
import { Form, Tick } from "./Forms";
import { Upload } from "./Upload";
import type { Employee } from "./model";
export function PeopleImport({ ctx, close }: { ctx: Desk; close: () => void }) {
  const [rows, set] = useState<string[][]>([]),
    [confirm, allow] = useState(false);
  let data: Employee[] = [],
    error = "";
  if (rows.length)
    try {
      data = profiles(rows);
    } catch (e) {
      error = (e as Error).message;
    }
  const exists = (x: Employee) => ctx.book.people.some((p) => p.id === x.id);
  const count = data.filter(exists).length;
  return (
    <Form
      title="Nhập hồ sơ tính lương"
      close={close}
      save={() => ctx.send({ op: "profiles", data })}
      disabled={!data.length || (!!count && !confirm)}
      label="Lưu hồ sơ"
    >
      <p>
        Mỗi mã một dòng. Không thay đổi kỳ đã chốt công. Dùng email giả định
        @example.test hoặc để trống.
      </p>
      <button
        onClick={() =>
          download("Ho-so-mau", profilesSheet(ctx.book.people.slice(0, 1)))
        }
      >
        Tải mẫu có một dòng minh họa
      </button>
      <Upload
        onRows={(rows) => {
          allow(false);
          set(rows);
        }}
      />
      {error && <p role="alert">{error}</p>}
      {data.length > 0 && (
        <>
          <b>
            Thêm {data.length - count} · Cập nhật {count}
          </b>
          {!!count && (
            <Tick
              name="Cập nhật hồ sơ trùng mã bằng dữ liệu vừa nhập"
              value={confirm}
              on={allow}
            />
          )}
          {data.map((x) => (
            <div className="rk-pair" key={x.id}>
              <span>
                {x.id} · {x.name}
              </span>
              <b>{exists(x) ? "Cập nhật" : "Thêm mới"}</b>
            </div>
          ))}
        </>
      )}
    </Form>
  );
}
