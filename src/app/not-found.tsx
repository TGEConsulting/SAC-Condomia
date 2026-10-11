import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-xl flex-col justify-center gap-5 p-6">
      <h1 className="text-3xl">No encontramos esa página</h1>
      <Link href="/panel" className="min-h-11 w-fit border-2 border-navy bg-surface px-6 py-2.5 font-extrabold">
        Ir al inicio
      </Link>
    </main>
  );
}
