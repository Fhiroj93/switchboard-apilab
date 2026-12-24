import Link from "next/link";
import type { ReactNode } from "react";
import { site } from "@/config/site";
import { Mark } from "./parts/mark";
import { ThemeLever } from "./parts/theme-lever";
import "./header.css";

/** The top row. The tool adds its own buttons as children. */
export function Header({ children }: { children?: ReactNode }) {
  return (
    <header className="top">
      <div className="frame top-row">
        <Link href="/" className="brand label">
          <Mark className="brand-mark" />
          {site.name}
        </Link>
        <div className="top-tools">
          {children}
          <a className="top-tool top-github" href={site.repo}>
            GitHub
          </a>
          <ThemeLever />
        </div>
      </div>
    </header>
  );
}
