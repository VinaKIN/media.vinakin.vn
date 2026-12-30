import { installFileAssist } from "../shared/ui/FileAssist";
if (document.readyState === "loading")
  document.addEventListener("DOMContentLoaded", installFileAssist, {
    once: true,
  });
else installFileAssist();
