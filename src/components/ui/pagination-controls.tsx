import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/components/ui/utils";

type PaginationControlsProps = {
  previousHref: string;
  nextHref: string;
  summary?: ReactNode;
  className?: string;
  summaryClassName?: string;
  controlsClassName?: string;
  linkClassName?: string;
  disabledLinkClassName?: string;
  previousLabel?: string;
  nextLabel?: string;
  disablePrevious?: boolean;
  disableNext?: boolean;
};

const DEFAULT_LINK_CLASS_NAME =
  "inline-flex h-8 items-center whitespace-nowrap shrink-0 rounded-lg border border-[#E4E4DE] bg-white px-3 text-xs font-semibold text-[#0B0D11] transition-colors hover:border-[#0B0D11]";
const DEFAULT_DISABLED_LINK_CLASS_NAME =
  "pointer-events-none cursor-not-allowed border-[#E4E4DE]/60 text-[#575B66]/40";

export function PaginationControls({
  previousHref,
  nextHref,
  summary,
  className,
  summaryClassName,
  controlsClassName,
  linkClassName,
  disabledLinkClassName,
  previousLabel = "Previous",
  nextLabel = "Next",
  disablePrevious = false,
  disableNext = false,
}: PaginationControlsProps) {
  return (
    <div
      className={cn(
        "mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#575B66]",
        className,
      )}
    >
      {summary ? <p className={cn("tabular-nums", summaryClassName)}>{summary}</p> : <span />}

      <div className={cn("flex gap-2", controlsClassName)}>
        <Link
          href={previousHref}
          aria-disabled={disablePrevious}
          tabIndex={disablePrevious ? -1 : undefined}
          className={cn(
            DEFAULT_LINK_CLASS_NAME,
            linkClassName,
            disablePrevious && [
              DEFAULT_DISABLED_LINK_CLASS_NAME,
              disabledLinkClassName,
            ],
          )}
        >
          {previousLabel}
        </Link>

        <Link
          href={nextHref}
          aria-disabled={disableNext}
          tabIndex={disableNext ? -1 : undefined}
          className={cn(
            DEFAULT_LINK_CLASS_NAME,
            linkClassName,
            disableNext && [
              DEFAULT_DISABLED_LINK_CLASS_NAME,
              disabledLinkClassName,
            ],
          )}
        >
          {nextLabel}
        </Link>
      </div>
    </div>
  );
}