import Link from "next/link";

export default function NotFound() {
  return (
    <div className="py-16 text-center">
      <p className="font-head text-lg font-bold">Page not found</p>
      <Link href="/" className="button-quiet mt-4 inline-flex items-center">Go home</Link>
    </div>
  );
}
