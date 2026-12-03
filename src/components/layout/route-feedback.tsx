import { Button } from "@/components/ui/button";

type RouteLoadingSkeletonProps = {
  title?: string;
  description?: string;
  blocks?: number;
};

type RouteErrorStateProps = {
  title?: string;
  description?: string;
  error?: unknown;
  onRetry?: () => void;
};

export function RouteLoadingSkeleton({
  title = "Loading view",
  description = "Fetching the latest data for this route.",
  blocks = 3,
}: RouteLoadingSkeletonProps) {
  return (
    <section
      className="rounded-2xl border border-[#E4E4DE] bg-white p-6"
      aria-busy="true"
      aria-live="polite"
      aria-label={title}
    >
      <div className="space-y-2">
        <div className="skeleton-shimmer h-4 w-36 rounded" />
        <p className="sr-only">{description}</p>
        <div className="skeleton-shimmer h-3.5 w-64 rounded" />
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: blocks }).map((_, index) => (
          <div
            key={`loading-block-${index}`}
            className="rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] p-4 space-y-3"
          >
            <div className="skeleton-shimmer h-3.5 w-28 rounded" />
            <div className="skeleton-shimmer h-7 w-20 rounded" />
            <div className="skeleton-shimmer h-3 w-full rounded" />
          </div>
        ))}
      </div>
    </section>
  );
}

export function RouteErrorState({
  title = "Something went wrong",
  description = "This route could not be rendered. Try again.",
  error,
  onRetry,
}: RouteErrorStateProps) {
  const errorMessage = error instanceof Error ? error.message : null;

  return (
    <section className="rounded-2xl border border-[#E4E4DE] bg-white p-6">
      <h1 className="font-display text-2xl font-bold text-[#0B0D11]">{title}</h1>
      <p className="mt-2 text-sm text-[#575B66]">{description}</p>

      {errorMessage ? (
        <p className="mt-3 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {errorMessage}
        </p>
      ) : null}

      {onRetry ? (
        <div className="mt-5">
          <Button onClick={onRetry}>Retry</Button>
        </div>
      ) : null}
    </section>
  );
}
