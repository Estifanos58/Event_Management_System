import { PublicFooter } from "@/components/public/public-footer";
import { PublicHeader } from "@/components/public/public-header";
import { PublicMotionProvider } from "@/components/public/motion-primitives";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <PublicMotionProvider>
      <div className="flex min-h-screen flex-col bg-[#F8F8F6] text-[#0B0D11]">
        <PublicHeader />
        <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-10" id="main-content">
          {children}
        </main>
        <PublicFooter />
      </div>
    </PublicMotionProvider>
  );
}
