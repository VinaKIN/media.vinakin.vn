// Máy chủ web gọi máy chủ CRM. Không có OPTIONS và header CORS: trình duyệt không gọi được.
export { handleIntake as POST } from "../../../../lib/web/server";
