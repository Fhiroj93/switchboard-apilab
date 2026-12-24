"use client";

import { lazy, Suspense, type ComponentType } from "react";
import { Choice } from "@/components/parts/choice";
import { CopyButton } from "@/components/parts/copy-button";
import { Tabs } from "@/components/parts/tabs";
import { draftStore, edit, noticeStore, tabStore, type Tab } from "@/lib/app/desk";
import { toLink } from "@/lib/request/share";
import type { Draft, Route } from "@/lib/request/types";
import { useStore } from "@/lib/store";
import { AuthTab } from "./auth-tab";
import { BodyTab } from "./body-tab";
import { HeadersTab, QueryTab } from "./fields";
import { LessonSlip } from "./lesson-slip";
import "./desk.css";

/** Comes with the first click on its tab: many visitors never need it. */
const CodeTab = lazy(() => import("./code-tab").then((module) => ({ default: module.CodeTab })));

const PANELS: Record<Tab, ComponentType> = { query: QueryTab, headers: HeadersTab, auth: AuthTab, body: BodyTab, code: CodeTab };

const tabsFor = ({ query, headers, auth, body }: Draft): { id: Tab; label: string; count?: number }[] => {
  const used = (rows: Draft["query"]) => rows.filter((row) => row.on && row.name).length;
  return [
    { id: "query", label: "Query", count: used(query) },
    { id: "headers", label: "Headers", count: used(headers) },
    { id: "auth", label: "Auth", count: auth.kind === "none" ? 0 : 1 },
    { id: "body", label: "Body", count: body.kind === "none" ? 0 : 1 },
    { id: "code", label: "Code" },
  ];
};

/** Your side of the desk: everything that goes into the call. */
export function Desk() {
  const draft = useStore(draftStore);
  const tab = useStore(tabStore);
  const Panel = PANELS[tab];
  return (
    <section className="desk" aria-labelledby="desk-title">
      <h2 id="desk-title" className="sr-only">
        Your request
      </h2>
      <LessonSlip />
      <NoticeStrip />
      <Tabs name="request" label="Parts of the request" items={tabsFor(draft)} value={tab} onChange={tabStore.write}>
        <Suspense fallback={<p className="hint">One moment.</p>}>
          <Panel />
        </Suspense>
      </Tabs>
      <RouteSwitch draft={draft} />
    </section>
  );
}

function NoticeStrip() {
  const notice = useStore(noticeStore);
  return (
    <div aria-live="assertive" id="notice" className="notice-place">
      {notice && (
        <div className="notice" data-tone={notice.tone}>
          <p>{notice.text}</p>
          {notice.more && notice.more.length > 0 && (
            <ul>
              {notice.more.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

const ROUTES: readonly { id: Route; label: string }[] = [
  { id: "direct", label: "Straight from your browser" },
  { id: "relay", label: "Through our relay" },
];
const ROUTE_SAYS: Record<Route | "practice", string> = {
  direct: "Only you and the API know about this call. Our server never sees it.",
  practice: "This goes to our practice API. It answers you and keeps nothing.",
  relay: "For APIs that do not take calls from web pages. Our server passes the call on, so it sees all of it, secrets too. It keeps nothing.",
};

function RouteSwitch({ draft: { route, url } }: { draft: Draft }) {
  const isPractice = route === "direct" && url.trim().startsWith("/");
  return (
    <div className="route">
      <Choice label="Way of the call" items={ROUTES} value={route} onChange={(next) => edit({ route: next })} />
      <p className="hint">{ROUTE_SAYS[isPractice ? "practice" : route]}</p>
      <CopyButton label="Copy a link to this request" text={() => toLink(draftStore.read(), location.origin + location.pathname)} className="text-link" />
    </div>
  );
}
