import { installFileAssist } from "../shared/ui/FileAssist";
import {observeUsage} from "../modules/settings/usage-preview";
observeUsage();
if (document.readyState === "loading")
  document.addEventListener("DOMContentLoaded", installFileAssist, {
    once: true,
  });
else installFileAssist();
