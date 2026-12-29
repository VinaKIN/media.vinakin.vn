// Chỉ giữ mã bản Marketing, không chuyển dữ liệu thư, vai trò hoặc URL tự do.
export type MarketingOrigin = "marketing" | "marketing-v10";

export function originOf(search: string): MarketingOrigin | null {
  const values = new URLSearchParams(search).getAll("from");
  const value = values[0];
  return values.length === 1 &&
    (value === "marketing" || value === "marketing-v10")
    ? value
    : null;
}

export function marketingLink(portable: boolean, from: MarketingOrigin) {
  return (portable ? "" : "/") + from + ".html";
}

export function campaignLink(portable: boolean, from: MarketingOrigin | null) {
  return from ? marketingLink(portable, from) + "#email" : null;
}

export function mailLink(
  portable: boolean,
  from: MarketingOrigin | null,
  section?: string,
) {
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (section) params.set("category", section);
  const path = portable ? "mail.html" : section ? "/mail/settings" : "/mail";
  return path + (params.size ? "?" + params : "");
}

export function inboxLink(from: MarketingOrigin) {
  return mailLink(true, from);
}
