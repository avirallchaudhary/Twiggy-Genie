import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#fcfaf7] text-stone-900">
      <header className="border-b border-stone-200 bg-white px-4 py-3">
        <div className="mx-auto flex max-w-5xl items-center">
          <Link
            href="/"
            className="text-lg font-extrabold tracking-tight text-stone-900"
          >
            Twiggy Genie
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-md px-4 py-16">
        <div className="rounded-xl border border-stone-200 bg-white p-6 text-center shadow-xs">
          <p className="text-sm font-bold text-orange-600">404</p>
          <h1 className="mt-1 text-xl font-bold text-stone-900">
            Page not found
          </h1>
          <p className="mt-2 text-sm text-stone-600">
            The page you asked for does not exist.
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-orange-600 px-5 text-sm font-semibold text-white hover:bg-orange-700"
          >
            Back to App
          </Link>
        </div>
      </main>
    </div>
  );
}
