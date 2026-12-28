type Preview = { mount?: boolean; profile?: string };

// Namespace presentation state only. The preview guard still decides access.
export function previewPreferenceKey(key: string, preview?: Preview) {
  if (!preview) return key;
  if (!preview.mount || !preview.profile) return "vk.v5.inactive." + key;
  return "vk.v5." + encodeURIComponent(preview.profile) + "." + key;
}

export function localPreferenceKey(key: string) {
  const view =
    typeof window === "undefined"
      ? undefined
      : (window as Window & { vkV5?: Preview }).vkV5;
  return previewPreferenceKey(key, view);
}
