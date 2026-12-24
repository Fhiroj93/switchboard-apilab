"use client";

import { SimplePage } from "@/components/simple-page";
import { site } from "@/config/site";

export default function ErrorPage({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <SimplePage title="The line went dead" sign="500">
      <p>Something broke on our side, not on yours. Try again. If it happens twice, tell us what you did and we will repair it.</p>
      <p>
        <button type="button" className="button button-strong" onClick={retry}>
          Try again
        </button>
      </p>
      <p>
        <a className="text-link" href={`${site.repo}/issues`}>
          Report the problem
        </a>
      </p>
    </SimplePage>
  );
}
