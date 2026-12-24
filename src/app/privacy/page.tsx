import type { Metadata } from "next";
import { SimplePage } from "@/components/simple-page";
import { site } from "@/config/site";

export const metadata: Metadata = {
  title: "Privacy",
  description: "Where your requests go, what the relay sees and what stays in your browser.",
  alternates: { canonical: "/privacy" },
};

export default function Privacy() {
  return (
    <SimplePage title="Who hears your call" sign="YOU">
      <h2>Straight from your browser</h2>
      <p>Normally a request goes from your browser to the API and back. Our server is not on the way and never hears of it. The API sees your IP address, as with every website you open.</p>
      <h2>Through the relay</h2>
      <p>Some APIs do not take calls from web pages. For these you can choose the relay. It is a program on our server that passes your call on, so it sees all of it: the address, the headers, the body, and any token or password in them. It writes nothing down. When the answer is on its way to you, the call is forgotten. The API then sees our server, not you.</p>
      <p>The relay is never used unless you choose it. It does not pass on cookies, and it reaches public addresses only.</p>
      <h2>The practice API</h2>
      <p>It runs on our server too. It checks what you send, answers, and keeps nothing. Do not send it real secrets. It has no use for them.</p>
      <h2>What stays in your browser</h2>
      <p>Your last 60 calls, the lessons you finished, and whether you like it light or dark. Tokens, passwords and cookies are taken out before a call goes into the history. You can clear the history at any time.</p>
      <h2>Links you share</h2>
      <p>A link to a request holds the request itself, after the # sign. Browsers do not send that part to any server. Secrets are taken out of links as well.</p>
      <h2>No tracking</h2>
      <p>There are no cookies, no accounts, no ads and no statistics about visitors.</p>
      <h2>What the hosting company sees</h2>
      <p>This site runs on Vercel, which keeps technical logs for a short time. They can hold your IP address and the page you asked for, as with every website. Our own code keeps your IP address in memory for a minute, and the firewall of Vercel counts calls to the relay by IP address. Both are only there to stop somebody from making hundreds of calls.</p>
      <h2>Questions</h2>
      <p>
        Write to{" "}
        <a className="text-link" href={`mailto:${site.author.email}`}>
          {site.author.email}
        </a>{" "}
        or{" "}
        <a className="text-link" href={site.repo}>
          read the code
        </a>
        . Everything on this page can be checked there.
      </p>
    </SimplePage>
  );
}
