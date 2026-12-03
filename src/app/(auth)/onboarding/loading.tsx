export default function OnboardingLoading() {
  return (
    <section aria-busy="true" aria-live="polite" aria-label="Loading organization onboarding form">
      <div className="space-y-2.5">
        <div className="skeleton-shimmer h-3 w-28 rounded" />
        <div className="skeleton-shimmer h-8 w-60 rounded-lg" />
        <div className="skeleton-shimmer h-4 w-full rounded" />
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="space-y-2 sm:col-span-2">
          <div className="skeleton-shimmer h-3 w-28 rounded" />
          <div className="skeleton-shimmer h-11 w-full rounded-xl" />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <div className="skeleton-shimmer h-3 w-32 rounded" />
          <div className="skeleton-shimmer h-11 w-full rounded-xl" />
        </div>
        <div className="space-y-2">
          <div className="skeleton-shimmer h-3 w-24 rounded" />
          <div className="skeleton-shimmer h-11 w-full rounded-xl" />
        </div>
        <div className="space-y-2">
          <div className="skeleton-shimmer h-3 w-16 rounded" />
          <div className="skeleton-shimmer h-11 w-full rounded-xl" />
        </div>
        <div className="pt-2 sm:col-span-2">
          <div className="skeleton-shimmer h-11 w-full rounded-xl" />
        </div>
      </div>

      <div className="skeleton-shimmer mx-auto mt-6 h-3.5 w-52 rounded" />
    </section>
  );
}
