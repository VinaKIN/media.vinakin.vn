import type { ComponentPropsWithoutRef } from "react";

// The static preview must work from disk, without the Next image endpoint.
export function Artwork({
  src,
  alt,
  ...props
}: Omit<ComponentPropsWithoutRef<"img">, "src" | "alt"> & {
  src: string;
  alt: string;
}) {
  const mini = src.replace("/atelier/", "/atelier/mini-");
  return (
    <picture className="at-art">
      <source media="(max-width: 560px)" type="image/webp" srcSet={mini} />
      <img {...props} decoding="async" src={src} alt={alt} />
    </picture>
  );
}
