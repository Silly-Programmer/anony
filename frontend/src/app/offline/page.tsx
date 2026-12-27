import Link from "next/link";

export default function OfflinePage() {
  return (
    <div className="py-16 text-center">
      <p className="font-head text-lg font-bold">You are offline</p>
      <p className="mt-1 text-sm text-muted">
        Check your connection. Your drafts are kept on this device and will still be here.
      </p>
      <Link href="/" className="button-quiet mt-4 inline-flex items-center">Try home</Link>
    </div>
  );
}
