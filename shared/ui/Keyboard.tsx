"use client";
import { useEffect } from "react";
import { trackKeyboard } from "./viewport";
import { installFileAssist } from "./FileAssist";
export function Keyboard({ files = false }: { files?: boolean }) {
  useEffect(() => (files ? installFileAssist() : undefined), [files]);
  useEffect(trackKeyboard, []);
  return null;
}
