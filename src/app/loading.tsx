import { EventCardSkeleton } from "@/components/public/skeleton-blocks";

export default function RootLoading() {
  return (
    <div
      className="min-h-screen bg-[#F8F8F6] text-[#0B0D11]"
      aria-busy="true"
      aria-label="Loading Dinkinesh home page"
    >
      <header className="sticky top-0 z-40 border-b border-[#E4E4DE]/90 bg-[#F8F8F6]/90">
        <div className="mx-auto flex h-18 w-full max-w-7xl items-center justify-between gap-8 px-4 sm:px-6">
          <div className="skeleton-shimmer h-5 w-28 rounded" />
          <div className="hidden items-center gap-7 md:flex">
            <div className="skeleton-shimmer h-4 w-16 rounded" />
            <div className="skeleton-shimmer h-4 w-20 rounded" />
            <div className="skeleton-shimmer h-4 w-20 rounded" />
            <div className="skeleton-shimmer h-4 w-14 rounded" />
            <div className="skeleton-shimmer h-4 w-16 rounded" />
          </div>
          <div className="skeleton-shimmer h-11 w-24 rounded-xl" />
        </div>
      </header>

      <main id="main-content">
        <section className="bg-[#0B0D11] text-white">
          <div className="mx-auto w-full max-w-7xl px-4 pb-28 pt-16 sm:px-6 lg:pb-36 lg:pt-24">
            <div className="grid gap-14 lg:grid-cols-[1.06fr_0.94fr] lg:items-center">
              <div>
                <div className="skeleton-shimmer-dark h-3.5 w-44 rounded" />
                <div className="mt-6 space-y-3">
                  <div className="skeleton-shimmer-dark h-12 w-full rounded-lg sm:h-15" />
                  <div className="skeleton-shimmer-dark h-12 w-4/5 rounded-lg sm:h-15" />
                </div>
                <div className="mt-6 space-y-2.5">
                  <div className="skeleton-shimmer-dark h-4 w-full max-w-xl rounded" />
                  <div className="skeleton-shimmer-dark h-4 w-5/6 max-w-lg rounded" />
                </div>
                <div className="mt-9 flex gap-4">
                  <div className="skeleton-shimmer-dark h-13 w-44 rounded-xl" />
                  <div className="skeleton-shimmer-dark h-13 w-36 rounded-xl" />
                </div>
              </div>

              <div className="mx-auto w-full max-w-[560px] overflow-hidden rounded-2xl border border-white/15 bg-[#12161F] lg:ml-auto lg:mr-0">
                <div className="skeleton-shimmer-dark aspect-16/10 w-full" />
                <div className="space-y-4 p-6 sm:p-7">
                  <div className="skeleton-shimmer-dark h-7 w-4/5 rounded" />
                  <div className="skeleton-shimmer-dark h-4 w-2/3 rounded" />
                  <div className="flex items-center justify-between border-t border-white/10 pt-4">
                    <div className="flex gap-2">
                      <div className="skeleton-shimmer-dark h-11 w-11 rounded-xl" />
                      <div className="skeleton-shimmer-dark h-11 w-11 rounded-xl" />
                      <div className="skeleton-shimmer-dark h-11 w-11 rounded-xl" />
                    </div>
                    <div className="skeleton-shimmer-dark h-11 w-32 rounded-xl" />
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-14 grid grid-cols-2 gap-6 border-t border-white/14 pt-8 sm:grid-cols-4 lg:mt-16">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={`hero-stat-sk-${idx}`} className="space-y-2">
                  <div className="skeleton-shimmer-dark h-3 w-24 rounded" />
                  <div className="skeleton-shimmer-dark h-9 w-20 rounded" />
                  <div className="skeleton-shimmer-dark h-3 w-32 rounded" />
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="relative z-20 mx-auto -mt-14 w-full max-w-7xl px-4 sm:px-6">
          <div className="rounded-2xl border border-[#DCDCD5] bg-white p-5 shadow-xl sm:p-7">
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-[1.35fr_0.95fr_0.85fr_0.9fr_auto]">
              <div className="skeleton-shimmer h-15 rounded-xl" />
              <div className="skeleton-shimmer h-15 rounded-xl" />
              <div className="skeleton-shimmer h-15 rounded-xl" />
              <div className="skeleton-shimmer h-15 rounded-xl" />
              <div className="skeleton-shimmer h-15 w-full rounded-xl lg:w-36" />
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-[#E4E4DE] pt-4">
              <div className="skeleton-shimmer h-8 w-80 max-w-full rounded-lg" />
              <div className="skeleton-shimmer h-8 w-56 max-w-full rounded-lg" />
            </div>
          </div>
        </section>

        <section className="mx-auto w-full max-w-7xl px-4 pb-12 pt-20 sm:px-6 lg:pt-28">
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="skeleton-shimmer h-[540px] rounded-2xl lg:col-span-7" />
            <div className="space-y-5 lg:col-span-5">
              <div className="skeleton-shimmer h-[168px] rounded-2xl" />
              <div className="skeleton-shimmer h-[168px] rounded-2xl" />
              <div className="skeleton-shimmer h-[168px] rounded-2xl" />
            </div>
          </div>

          <div className="mt-20 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, idx) => (
              <EventCardSkeleton key={`carousel-sk-${idx}`} />
            ))}
          </div>
        </section>

        <section className="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 lg:py-28">
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="skeleton-shimmer h-[350px] rounded-2xl lg:col-span-7 sm:h-[410px]" />
            <div className="skeleton-shimmer h-[350px] rounded-2xl lg:col-span-5 sm:h-[410px]" />
            <div className="skeleton-shimmer h-[330px] rounded-2xl lg:col-span-5 sm:h-[370px]" />
            <div className="skeleton-shimmer h-[330px] rounded-2xl lg:col-span-7 sm:h-[370px]" />
          </div>
          <div className="mt-6 grid gap-6 md:grid-cols-3">
            <div className="skeleton-shimmer h-72 rounded-2xl" />
            <div className="skeleton-shimmer h-72 rounded-2xl" />
            <div className="skeleton-shimmer h-72 rounded-2xl" />
          </div>
        </section>
      </main>
    </div>
  );
}
