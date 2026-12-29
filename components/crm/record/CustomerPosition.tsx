import { useState } from "react";
import { MapPin, MapPinOff } from "lucide-react";
import { customerPins, type Row } from "../../../lib/crm/sales-model";
import { Dialog } from "../SalesUI";
import { useSales } from "../useSales";

export function PositionLink({ row }: { row: Row }) {
  const [open, set] = useState(false);
  return (
    <>
      <button type="button" onClick={() => set(true)}>
        <MapPin size={16} />{" "}
        {row.customerPin ? row.customerPin + " · Xóa vị trí" : "Ghim vị trí"}
      </button>
      {open && <CustomerPosition fromInfo row={row} close={() => set(false)} />}
    </>
  );
}

export function CustomerPosition({
  row,
  close,
  fromInfo,
}: {
  fromInfo?: boolean;
  row: Row;
  close: () => void;
}) {
  const m = useSales();
  const [initial] = useState({ revision: m.revision, pin: row.customerPin });
  const changed = initial.revision !== m.revision;
  return (
    <Dialog
      title={
        (initial.pin ? "Xóa vị trí" : fromInfo ? "Ghim vị trí" : "Xóa vị trí · Chưa có điểm ghim") +
        " · " +
        row.id
      }
      onClose={close}
      save={initial.pin ? "Xác nhận xóa vị trí" : "Lưu điểm ghim"}
      onSave={
        changed
          ? undefined
          : (data) => {
              const customerPin = customerPins.find(
                (p) => p === data.get("point"),
              );
              if (!initial.pin && !customerPin) {
                m.warn("Chọn một điểm ghim.");
                return;
              }
              if (
                m.run(
                  initial.pin
                    ? { id: row.id, action: "removePin" }
                    : { id: row.id, action: "placePin", data: { customerPin } },
                  initial.pin
                    ? "Đã gỡ điểm ghim của " + row.name + "."
                    : "Đã ghim vị trí của " + row.name + ".",
                )
              )
                close();
            }
      }
    >
      <h3>{row.name}</h3>
      {changed ? (
        <p role="alert">
          Hồ sơ vừa thay đổi. Đóng và mở lại để xem vị trí hiện tại.
        </p>
      ) : initial.pin ? (
        <>
          <p>
            <MapPinOff size={18} /> Gỡ điểm ghim <strong>{initial.pin}</strong>{" "}
            khỏi hồ sơ này?
          </p>
          <p>Địa chỉ giao hàng và lịch sử đi tuyến vẫn được giữ nguyên.</p>
        </>
      ) : (
        <>
          <p>
            Chưa có vị trí để xóa. Chọn điểm hẹn mẫu cho lần ghé khách tiếp
            theo.
          </p>
          <fieldset className="vk-ca-options">
            <legend>Điểm hẹn tại cơ sở</legend>
            {customerPins.map((pin) => (
              <label key={pin}>
                <input required type="radio" name="point" value={pin} />
                {pin}
              </label>
            ))}
          </fieldset>
        </>
      )}
      <small>Điểm ghim minh họa, không thu thập GPS thiết bị.</small>
    </Dialog>
  );
}
