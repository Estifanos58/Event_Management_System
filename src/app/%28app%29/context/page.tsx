import { switchContextFormAction } from "@/domains/identity/actions";
import { requireDashboardSnapshot } from "../_lib/access";

export default async function ContextPage() {
  const snapshot = await requireDashboardSnapshot();

  return (
    <div className="space-y-6">
      <header className="border-b border-[#E4E4DE] pb-5">
        <p className="text-xs font-medium text-[#575B66]">Access Scope</p>
        <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-[#0B0D11]">
          Choose Your Context
        </h1>
        <p className="mt-1 text-sm text-[#575B66]">
          Switch between organization, event staff, and attendee scopes before opening restricted workspaces.
        </p>
      </header>

      <main>
        <section className="rounded-2xl border border-[#E4E4DE] bg-white p-5">
          <ul className="divide-y divide-[#E4E4DE]">
            {snapshot.contexts.map((context) => (
              <li key={`${context.type}:${context.id}`} className="py-3.5 first:pt-0 last:pb-0">
                <form
                  action={switchContextFormAction}
                  className="flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-display text-sm font-bold text-[#0B0D11]">{context.label}</p>
                    <p className="mt-0.5 font-mono text-xs uppercase text-[#575B66]">
                      {context.type} · {context.role}
                    </p>
                  </div>
                  <input type="hidden" name="contextType" value={context.type} />
                  <input type="hidden" name="contextId" value={context.id} />
                  <button
                    type="submit"
                    className="inline-flex h-9 items-center rounded-xl bg-[#0B0D11] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1E232B] whitespace-nowrap shrink-0"
                  >
                    Activate
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
