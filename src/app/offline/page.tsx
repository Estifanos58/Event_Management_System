import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Offline",
  robots: {
    index: false,
    follow: false,
  },
};

export default function OfflinePage() {
  return (
    <div className="flex min-h-[75vh] items-center justify-center bg-[#F8F8F6] px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-[#E4E4DE] bg-white p-8 text-center">
        <p className="font-mono text-xs uppercase tracking-wider text-[#E24A22]">
          Offline Fallback
        </p>
        <h1 className="mt-2 font-display text-2xl font-bold text-[#0B0D11]">
          Connection paused
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#575B66]">
          You are currently offline. If you are operating gate check-in, previously loaded check-in consoles continue queuing scans locally and will sync once network access resumes.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href="/staff/checkin"
            className="inline-flex h-10 items-center justify-center rounded-xl bg-[#0B0D11] px-4 text-sm font-semibold text-white hover:bg-[#1E222B]"
          >
            Open Check-In Console
          </Link>
          <Link
            href="/attendee/tickets"
            className="inline-flex h-10 items-center justify-center rounded-xl border border-[#E4E4DE] bg-white px-4 text-sm font-semibold text-[#0B0D11] hover:border-[#0B0D11]"
          >
            My Tickets
          </Link>
        </div>
      </div>
    </div>
  );
}
