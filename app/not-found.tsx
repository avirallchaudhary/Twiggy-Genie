import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-zinc-100 text-zinc-900">
      <header className="bg-[#131921] px-4 py-3 text-white shadow-xs">
        <div className="mx-auto flex max-w-5xl items-center">
          <Link href="/" className="text-lg font-bold tracking-tight text-white">
            Twiggy Genie
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-md px-4 py-16">
        <div className="rounded-lg border border-zinc-200 bg-white p-6 text-center shadow-xs">
          <p className="text-sm font-bold text-orange-600">404</p>
          <h1 className="mt-1 text-xl font-bold text-zinc-900">
            Page not found
          </h1>
          <p className="mt-2 text-sm text-zinc-600">
            The page you asked for does not exist.
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-md bg-orange-500 px-5 text-sm font-semibold text-white hover:bg-orange-600"
          >
            Back to Chat
          </Link>
        </div>
      </main>
    </div>
  );
}
