import Link from "next/link";
import { contactLinks, site } from "@/config/site";
import "./footer.css";

/** Five more lines, but these lead out of the site. Point at one and a plug goes in. */
export function Footer() {
  return (
    <footer className="foot">
      <div className="frame foot-sides">
        <div>
          <h2 className="foot-title">Lines to the maker</h2>
          <ul className="foot-lines">
            {contactLinks.map(({ label, href }) => (
              <li key={label}>
                <a href={href} className="foot-line">
                  <span className="foot-socket" aria-hidden="true">
                    <span className="foot-plug" />
                  </span>
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </div>
        <div className="foot-words">
          <p>
            Made by <a href={site.author.github} className="text-link">{site.author.name}</a>. {site.name} is free, needs no account, and its code is open under the MIT licence.
          </p>
          <ul className="foot-more">
            <li>
              <a href={site.repo}>Code on GitHub</a>
            </li>
            <li>
              <a href={`${site.repo}/issues`}>Report a problem</a>
            </li>
            <li>
              <Link href="/privacy">Privacy</Link>
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
