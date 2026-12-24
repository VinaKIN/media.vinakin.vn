import { useEffect, useState, type RefObject } from "react";

export function usePhone() {
  const [phone, set] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 760px)");
    const read = () => set(query.matches);
    read();
    query.addEventListener("change", read);
    return () => query.removeEventListener("change", read);
  }, []);
  return phone;
}

// Thanh địa chỉ co giãn khoảng 100px, bàn phím luôn cao hơn 150px.
export const keyboardShown = (
  width: number,
  hidden: number,
  shown: boolean,
  typing: boolean,
) => width <= 760 && hidden > 150 && (shown || typing);

// Trình duyệt điện thoại không thu nhỏ trang khi mở bàn phím, nên ô soạn tin bị
// che. Hook này đo phần còn nhìn thấy và báo cho CSS qua data-keyboard.
export function usePhoneKeyboard(app: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const view = window.visualViewport;
    const node = app.current;
    if (!view || !node) return;
    let width = 0;
    let full = 0;
    let shown = false;
    const fit = () => {
      // Người dùng đang tự phóng to: không đổi bố cục.
      if (view.scale > 1.05) return;
      if (window.innerWidth !== width) {
        width = window.innerWidth;
        full = 0;
      }
      // Khung trang không co theo bàn phím: còn mốc đúng khi xoay máy lúc đang gõ.
      full = Math.max(
        full,
        document.documentElement.clientHeight,
        window.innerHeight,
        view.height,
      );
      const typing =
        node.contains(document.activeElement) &&
        !!document.activeElement?.matches("input, textarea");
      shown = keyboardShown(width, full - view.height, shown, typing);
      node.toggleAttribute("data-keyboard", shown);
      node.style.setProperty("--vc-view-height", view.height + "px");
      node.style.setProperty("--vc-view-top", view.offsetTop + "px");
    };
    fit();
    view.addEventListener("resize", fit);
    view.addEventListener("scroll", fit);
    node.addEventListener("focusin", fit);
    return () => {
      view.removeEventListener("resize", fit);
      view.removeEventListener("scroll", fit);
      node.removeEventListener("focusin", fit);
    };
  }, [app]);
}
