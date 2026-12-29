import { createRoot } from "react-dom/client";
import { LoginPreview } from "../modules/identity/LoginPreview";

// The e-mail/OTP walk-through is for local files only. Old bookmarks on
// the web must use the existing sign-in gate in the same directory (also V5).
if (location.protocol === "file:") {
  createRoot(document.getElementById("root")!).render(<LoginPreview />);
} else {
  const scoped = Reflect.get(window, "vkV5") || location.pathname.includes("/v5/");
  try {
    if (!scoped) sessionStorage.setItem("vk.entry.home", "1");
    location.replace("index.html");
  } catch {
    location.replace(scoped ? "index.html" : "./");
  }
}
