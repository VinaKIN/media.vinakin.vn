import { useEffect, useState } from "react";

type Library = {
  docs: {
    tab: number;
    brand: string;
    versions: { preview?: string; removed?: boolean }[];
  }[];
};

// Read the immutable version chosen when the document was issued, never the latest upload.
export function CompanyLogo({ version }: { version: number }) {
  const [picture, show] = useState<{ version: number; url: string }>();
  useEffect(() => {
    let cancelled = false;
    if (typeof indexedDB === "undefined") return;
    const open = indexedDB.open("vk.settings.review.05.v3", 1);
    open.onupgradeneeded = () => open.transaction?.abort();
    open.onsuccess = () => {
      const db = open.result;
      try {
        const request = db
          .transaction("preview")
          .objectStore("preview")
          .get("library");
        request.onsuccess = () => {
          const data: Library | undefined = request.result;
          const entry = data?.docs.find((d) => d.brand === "VK" && d.tab === 2)
            ?.versions[version - 1];
          const url = entry?.preview;
          if (
            !cancelled &&
            !entry?.removed &&
            url &&
            /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(url)
          )
            show({ version, url });
        };
      } finally {
        db.close();
      }
    };
    return () => {
      cancelled = true;
    };
  }, [version]);
  if (picture?.version !== version) return null;
  return (
    <svg
      className="pr-logo"
      role="img"
      aria-label={"Logo doanh nghiệp v" + version}
      width="64"
      height="40"
    >
      <image
        href={picture.url}
        width="100%"
        height="100%"
        preserveAspectRatio="xMidYMid meet"
      />
    </svg>
  );
}
