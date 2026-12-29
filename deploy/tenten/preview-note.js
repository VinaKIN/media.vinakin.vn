// The notice belongs to the isolated server package, not to the public site.
(() => {
  if (window.top !== window) return;
  const label = "Bản dùng thử · Không nhập dữ liệu thật";
  document.title = "Bản thử · " + document.title;
  const banner = document.createElement("div");
  banner.setAttribute("role", "status");
  banner.textContent = label;
  banner.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom, 0px) + 12px);z-index:2147483600;pointer-events:none;max-width:calc(100vw - 32px);width:max-content;padding:8px 14px;background:#102b4df2;color:#fff4dc;border:1px solid #d3b276;border-radius:12px;text-align:center;font:600 12px/1.5 system-ui";
  document.body.append(banner);
  setTimeout(() => banner.remove(), 5500);
})();
