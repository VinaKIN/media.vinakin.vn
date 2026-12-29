"use client";
import { useEffect } from "react";
import { trackKeyboard } from "./viewport";
export function Keyboard() {
  useEffect(trackKeyboard, []);
  return null;
}
