export const permissionURL = "https://crm.vinakin.vn/v5/permissions.html#3.10";

export function previewEnvironment(protocol: string, host: string) {
  if (protocol === "https:" && host === "crm.vinakin.vn") return "CRM mẫu";
  if (protocol === "file:") return "CRM mẫu trên máy";
  return "CRM mẫu · Phát triển";
}

export function ReleaseInfo({ simulator = false }: { simulator?: boolean }) {
  if (typeof document === "undefined") return null;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="vk-release"]');
  const tag = meta?.content.match(/^([a-f0-9]{12})\|(\d{4}-\d{2}-\d{2})$/);
  const env = previewEnvironment(location.protocol, location.host);
  const v5 = simulator || "vkV5" in window;
  return (
    <div aria-label="Thông tin phiên bản" role="group" data-vk-release=""
      style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "6px 14px",
        fontSize: 13, lineHeight: 1.6, padding: "8px 0", overflowWrap: "anywhere" }}>
      <strong>{env}{v5 ? " · Mô phỏng V5" : ""}</strong>
      {tag ? <>
        <span>Phiên bản <b style={{fontFamily:"monospace"}}>{v5 ? "V5" : "CRM"}-{tag[1]}</b></span>
        <span>Cập nhật <time dateTime={tag[2]}>{tag[2].split("-").reverse().join("/")}</time></span>
      </> : <span>Chưa có thông tin bản dựng</span>}
    </div>
  );
}
