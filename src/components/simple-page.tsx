import type { ReactNode } from "react";
import { Footer } from "./footer";
import { Header } from "./header";
import "./simple-page.css";

/** The frame of the small pages: a sentence on the board, and the text on the desk below. */
export function SimplePage({ title, sign, children }: { title: string; /** Three letters for the big flaps. */ sign: string; children: ReactNode }) {
  return (
    <>
      <Header />
      <main id="main" className="simple">
        <div className="simple-board">
          <div className="frame simple-top">
            <span className="simple-sign label" aria-hidden="true">
              {[...sign].map((letter, i) => (
                <span key={i}>{letter}</span>
              ))}
            </span>
            <h1>{title}</h1>
          </div>
        </div>
        <div className="frame simple-text">{children}</div>
      </main>
      <Footer />
    </>
  );
}
