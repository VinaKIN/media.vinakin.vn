export function entryTarget(
  path: string,
  hash: string,
  search: string,
  v5: boolean,
) {
  return !v5 && path === "/" && !hash && !search;
}

export const legacyTabs = [
  "db",
  "new",
  "post",
  "kanban",
  "cluster",
  "cal",
  "ch",
  "seo",
  "media",
  "kt",
  "chan",
  "adv",
  "set",
] as const;
export const oldDestination = (hash: string) =>
  legacyTabs.find((key) => hash === "#legacy-" + key);

// Dedicated preview return, never a URL provided by a query parameter.
export const chatbotSignIn = "index.html#resume-chatbot-v10";
export function isChatbotSignIn(
  url: Pick<Location, "protocol" | "pathname" | "hash" | "search">,
) {
  return (
    (url.protocol === "https:" || url.protocol === "http:") &&
    url.pathname + url.search + url.hash === "/" + chatbotSignIn
  );
}

// Keep the existing sign-in and explicit legacy bookmarks. Never copy sign-in fields.
export function bindEntry() {
  if (
    location.protocol === "file:" ||
    Reflect.get(window, "vkV5") ||
    location.pathname.includes("/v5/")
  )
    return false;
  let fromId = false;
  try {
    fromId =
      sessionStorage.getItem("vk.entry.home") === "1" &&
      location.pathname === "/index.html";
    sessionStorage.removeItem("vk.entry.home");
  } catch {
    /* A direct link still works without storage. */
  }
  const home = entryTarget(
    fromId ? "/" : location.pathname,
    location.hash,
    location.search,
    false,
  );
  const tab = oldDestination(location.hash);
  const resumeChatbot = isChatbotSignIn(location);
  if (!home && !tab && !resumeChatbot) return false;
  const modal = document.getElementById("loginMod");
  if (!modal) return false;
  const observer = new MutationObserver(check);
  observer.observe(modal, { attributes: true, attributeFilter: ["class"] });
  window.addEventListener("pageshow", check);
  const timer = window.setInterval(check, 250);
  const timeout = window.setTimeout(() => clearInterval(timer), 15000);
  function check() {
    const server = Reflect.get(window, "SRV");
    if (!server?.on || modal?.classList.contains("open")) return;
    observer.disconnect();
    clearInterval(timer);
    clearTimeout(timeout);
    window.removeEventListener("pageshow", check);
    if (home && !location.hash) location.replace("home.html");
    const destination = resumeChatbot ? "adv" : tab;
    if (!destination) return;
    const item = document.getElementById("nav-" + destination);
    if (!item || item.hidden || getComputedStyle(item).display === "none") return;
    if (resumeChatbot) {
      // Opening the old sandbox here would also start a new conversation.
      if (server.demo === true && isChatbotSignIn(location))
        location.replace("marketing-v10.html#chatbot");
    } else if (oldDestination(location.hash) === tab) {
      item.click();
    }
  }
  check();
  return home;
}
