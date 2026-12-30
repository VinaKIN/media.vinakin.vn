import { createRoot } from "react-dom/client";
import { SettingsRoot as Center } from "../modules/operations/Root";
import { previewChoice, remember } from "../modules/settings/logic/preview-identity";

const root = createRoot(document.getElementById("root")!);
try {
  // Only the static preview starts with a sample identity.
  if (!previewChoice(sessionStorage)) remember(sessionStorage, "director", undefined, true);
  root.render(<Center portable />);
} catch {
  root.render(
    <main role="alert">
      Không xác minh được vai trò thử. Vui lòng kiểm tra quyền lưu của trình duyệt
      và tài khoản đang chọn.
    </main>,
  );
}
