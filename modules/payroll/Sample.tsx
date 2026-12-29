import { useEffect, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Panel } from "./Panels";
import { lines } from "./logic/public-sample";
const rows = [
  "NV-MẪU",
  "Nhân viên mẫu",
  "Kinh doanh",
  100000000,
  20000000,
  30000000,
  10000000,
  25000000,
  85000000,
  "85%",
  8000000,
  1000000,
  1000000,
  500000,
  "26 ngày",
  "26 ngày",
  "90 / 100",
  null,
  null,
  null,
  null,
  null,
  null,
  0,
  100000,
  null,
  10000000,
  600000,
  9400000,
  0,
  9400000,
];
export function Sample({ close }: { close: () => void }) {
  const [hidden, hide] = useState(true);
  useEffect(() => {
    const lock = () => {
      if (document.hidden) hide(true);
    };
    document.addEventListener("visibilitychange", lock);
    return () => document.removeEventListener("visibilitychange", lock);
  }, []);
  return (
    <Panel
      side
      title="Phiếu mẫu · 31 dòng"
      close={close}
      footer={
        <>
          <button onClick={() => hide(!hidden)}>
            {hidden ? <Eye /> : <EyeOff />}
            {hidden ? "Hiện số tiền" : "Ẩn số tiền"}
          </button>
          <button className="p-primary" onClick={close}>
            Đóng phiếu
          </button>
        </>
      }
    >
      <div className="p-caution">
        <b>Minh họa · Không dùng để chốt lương</b>
        <p>
          Số liệu giả định để kiểm tra bố cục. Các tỷ lệ trong tên dòng chỉ để
          đối chiếu. Chưa áp dụng hoa hồng, trừ đi trễ hay tạm ứng. Thuế và bảo
          hiểm là số nhập mẫu.
        </p>
      </div>
      <dl>
        {lines.map(([label, code], i) => (
          <div className="p-pair" key={label}>
            <dt>
              {label}
              <small>
                {code ||
                  (i < 3 ? "Hồ sơ nhân viên" : "Cần xác nhận cách tổng hợp")}
              </small>
            </dt>
            <dd>
              {rows[i] === null
                ? "Chờ xác nhận"
                : typeof rows[i] === "number"
                  ? hidden
                    ? "••••••"
                    : rows[i].toLocaleString("vi-VN") + " đ"
                  : rows[i]}
            </dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}
