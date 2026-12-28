import { createRoot } from "react-dom/client";
import { LoginPreview } from "../modules/identity/LoginPreview";

// The e-mail/OTP walk-through is for local files only. Old bookmarks on
// the web must use the existing sign-in gate in the same directory (also V5).
if (location.protocol === "file:") {
  createRoot(document.getElementById("root")!).render(<LoginPreview />);
} else {
  location.replace("index.html");
}
