import { createRoot } from "react-dom/client";
import { MailApp } from "../../modules/mail/public";
import "../../app/mail/mail.css";

createRoot(document.getElementById("vk-mail")!).render(<MailApp portable />);
