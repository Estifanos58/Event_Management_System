import { AuthKineticShell } from "@/components/auth/auth-kinetic-shell";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <AuthKineticShell>{children}</AuthKineticShell>;
}
