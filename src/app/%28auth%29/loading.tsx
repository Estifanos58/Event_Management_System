export default function AuthLoading() {
  return (
    <section aria-busy="true" aria-label="Loading authentication form">
      <header className="space-y-2.5">
        <div className="skeleton-shimmer h-9 w-44 rounded-lg" />
        <div className="skeleton-shimmer h-4 w-64 rounded" />
      </header>

      <div className="mt-8 space-y-5">
        <div className="space-y-2">
          <div className="skeleton-shimmer h-3.5 w-28 rounded" />
          <div className="skeleton-shimmer h-10 w-full rounded-lg" />
        </div>

        <div className="space-y-2">
          <div className="skeleton-shimmer h-3.5 w-24 rounded" />
          <div className="skeleton-shimmer h-10 w-full rounded-lg" />
        </div>

        <div className="skeleton-shimmer mt-4 h-11 w-full rounded-lg" />
      </div>

      <div className="mt-8 flex justify-center">
        <div className="skeleton-shimmer h-4 w-48 rounded" />
      </div>
    </section>
  );
}
