import { ExternalLink, Link2, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { Modal } from "./Agenda";
import { ZaloCustomerInbox } from "./ZaloCustomerInbox";

// Public preview must never ask for a Bot Token or claim a live connection.
export function ZaloChannelPanel({
  live,
  close,
}: {
  live: boolean;
  close: () => void;
}) {
  const [tab, setTab] = useState<"inbox" | "settings">("inbox");
  return (
    <Modal label="Chăm sóc khách hàng · Zalo" close={close}>
      <div className="vc-zalo-setup">
        <div className="vc-zalo-tabs">
          <button
            data-first
            aria-pressed={tab === "inbox"}
            onClick={() => setTab("inbox")}
          >
            Hộp thư Zalo
          </button>
          <button
            aria-pressed={tab === "settings"}
            onClick={() => setTab("settings")}
          >
            Thiết lập kết nối
          </button>
        </div>
        {!live && (
          <div hidden={tab !== "inbox"}>
            <ZaloCustomerInbox />
          </div>
        )}
        {tab === "inbox" ? (
          live ? (
            <section className="vc-zalo-section">
              <h3>Hộp thư Zalo chưa khả dụng</h3>
              <p>
                Chưa có dịch vụ hộp thư đã xác thực trên máy chủ. Không hiện dữ
                liệu mẫu thay thế.
              </p>
              <button onClick={() => setTab("settings")}>Xem thiết lập</button>
            </section>
          ) : null
        ) : (
          <>
            <section className="vc-zalo-section">
              <div className="vc-zalo-heading">
                <Link2 size={20} />
                <h3>Zalo Bot chính thức</h3>
              </div>
              <span className="vc-zalo-state" role="status">
                Chưa cấu hình kết nối máy chủ
              </span>
              <p>
                Bot là tài khoản riêng. Sau khi được cấp quyền, Bot có thể nhận
                và gửi tin trong các cuộc trò chuyện được Zalo hỗ trợ. Không đọc
                tin nhắn riêng của nhân viên.
              </p>
              <ol>
                <li>Quản trị tạo Bot VinaKIN trong Zalo Bot Manager.</li>
                <li>Cấp khóa cho máy chủ VinaKIN qua kho bí mật riêng.</li>
                <li>
                  Kiểm tra quyền nhóm Beta và liên kết hội thoại được phép với
                  công trình.
                </li>
              </ol>
              <a
                className="vc-zalo-link"
                href="https://docs.zaloplatforms.com/docs/BOT/create_bot"
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink size={16} /> Hướng dẫn tạo Bot
              </a>
            </section>
            <section className="vc-zalo-section">
              <h3>Zalo cá nhân</h3>
              <span className="vc-zalo-state">Mở thủ công</span>
              <p>
                Nhân viên vẫn dùng tài khoản Zalo của mình. Chưa có phương thức
                đồng bộ hai chiều cá nhân được xác minh.
              </p>
              <a
                className="vc-zalo-link"
                href="https://chat.zalo.me/"
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink size={16} /> Mở Zalo Web
              </a>
            </section>
          </>
        )}
        <p className="vc-zalo-safe">
          <ShieldCheck size={17} />
          {live
            ? "Chưa cấu hình kết nối. Không nhập khóa hoặc thông tin khách hàng tại đây."
            : "Bản xem trước công khai. Không nhập khóa kết nối hoặc tin nhắn thật."}
        </p>
      </div>
    </Modal>
  );
}
