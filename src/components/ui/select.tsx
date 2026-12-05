import type { SelectHTMLAttributes } from "react";
import { cn } from "./utils";

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "h-10 w-full rounded-xl border border-[#E4E4DE] bg-white px-3.5 py-2 text-sm text-[#0B0D11] focus-visible:border-[#0B0D11] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B0D11]/15 disabled:bg-[#F8F8F6] disabled:text-[#575B66]",
        className,
      )}
      {...props}
    />
  );
}
