// The permission simulator has its own protected pages under /v5/.
export function canOpenMarketingPreview(portable: boolean, previews = true) {
  return (
    previews && !(portable && typeof window !== "undefined" && "vkV5" in window)
  );
}

export function marketingEntry(portable: boolean, previews = true) {
  const file = canOpenMarketingPreview(portable, previews)
    ? "marketing-v10.html"
    : "index.html";
  return portable ? file : "/" + file;
}
