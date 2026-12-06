import type { Metadata } from "next";
import { AuthKineticShell } from "@/components/auth/auth-kinetic-shell";

export const metadata: Metadata = {
  title: "Account Access",
  robots: {
    index: false,
    follow: false,
  },
};

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <AuthKineticShell>{children}</AuthKineticShell>;
}
