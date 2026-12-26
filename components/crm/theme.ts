export const themeKey = "vk-cc-theme";
export function themeName(saved: string | null) {
  return saved === "dark" ? "dark" : "light";
}

// Runs before the app mounts, also on static pages opened offline.
export const themeBoot = `(function(){var t="light";try{if(localStorage.getItem("${themeKey}")==="dark") t="dark"}catch{}document.documentElement.dataset.vkFirst=t})()`;
