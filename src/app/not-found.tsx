import type { Metadata } from "next";
import Link from "next/link";
import { SimplePage } from "@/components/simple-page";

export const metadata: Metadata = { title: "Wrong number" };

export default function NotFound() {
  return (
    <SimplePage title="Wrong number" sign="404">
      <p>Nobody lives at this address. The link you followed is old, or it has a typing mistake. In the language of APIs this is a 404: the server works, but there is nothing here.</p>
      <Link href="/" className="button button-strong">
        Back to the switchboard
      </Link>
    </SimplePage>
  );
}
