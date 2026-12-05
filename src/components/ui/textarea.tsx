import type { TextareaHTMLAttributes } from "react";
import { cn } from "./utils";

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "min-h-24 w-full rounded-xl border border-[#E4E4DE] bg-white px-3.5 py-2.5 text-sm text-[#0B0D11] placeholder:text-[#575B66]/70 focus-visible:border-[#0B0D11] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B0D11]/15 disabled:bg-[#F8F8F6] disabled:text-[#575B66]",
        className,
      )}
      {...props}
    />
  );
}
