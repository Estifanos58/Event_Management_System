import { PublicFooter, PublicHeader } from "@/components/layout/public-chrome";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#faf9f7] text-gray-900">
      <PublicHeader />
      <main id="main-content" className="page-enter">{children}</main>
      <PublicFooter />
    </div>
  );
}
