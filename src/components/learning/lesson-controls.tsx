"use client";
import { createContext, useContext } from "react";
import { createPortal } from "react-dom";
import { Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export type Reaction = "correct" | "retry" | "pair" | null;
export const LessonReaction = createContext<(value: Reaction) => void>(() => {});
export const CheckSlot = createContext<HTMLDivElement | null>(null);

// Keep answer validation in the exercise, with one primary action in the lesson footer.
export function LessonCheck({ disabled, busy, onCheck }: {
  disabled: boolean; busy?: boolean; onCheck: () => void;
}) {
  const slot = useContext(CheckSlot);
  const button = <Button type="button" disabled={disabled || busy} onClick={onCheck}>
    {busy ? <Loader2 size={17} className="spin" /> : <Check size={17} />} Kiểm tra
  </Button>;
  return slot ? createPortal(button, slot) : button;
}
