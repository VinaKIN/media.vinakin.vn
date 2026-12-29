// Safari có thể thu nhỏ vùng nhìn thấy mà không thay đổi chiều cao bố cục.
export function trackKeyboard() {
  const view = window.visualViewport;
  if (!view) return;
  const el = document.documentElement;
  let frame = 0;
  const apply = () => {
    const typing =
      document.activeElement?.matches(
        "input,textarea,[contenteditable=true]",
      ) ||
      document.activeElement?.shadowRoot?.activeElement?.matches(
        "input,textarea,[contenteditable=true]",
      );
    if (!typing || view.scale !== 1 || window.innerHeight - view.height < 72) {
      el.removeAttribute("data-vk-keyboard");
      el.style.removeProperty("--vk-height");
      el.style.removeProperty("--vk-top");
      return;
    }
    el.toggleAttribute("data-vk-keyboard", true);
    el.style.setProperty("--vk-height", view.height + "px");
    el.style.setProperty("--vk-top", view.offsetTop + "px");
  };
  const update = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(apply);
  };
  view.addEventListener("resize", update);
  view.addEventListener("scroll", update);
  document.addEventListener("focusin", update);
  document.addEventListener("focusout", update);
  return () => {
    cancelAnimationFrame(frame);
    view.removeEventListener("resize", update);
    view.removeEventListener("scroll", update);
    document.removeEventListener("focusin", update);
    document.removeEventListener("focusout", update);
  };
}
