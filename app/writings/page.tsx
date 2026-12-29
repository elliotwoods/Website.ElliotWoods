import type { Metadata } from "next";
import Link from "next/link";
import { formatDate, writings } from "@/lib/writings";

const description = "Writings by Elliot Woods.";

export const metadata: Metadata = {
  title: "Writings",
  description,
  alternates: { canonical: "/writings" },
  openGraph: { title: "Writings | Elliot Woods", description, type: "website", url: "/writings" }
};

export default function WritingsPage() {
  return (
    <main className="writings">
      <h1>Writings</h1>
      <ul className="writings-list">
        {writings.map(({ slug, title, date, summary }) => (
          <li key={slug}>
            <h2>
              <Link href={`/writings/${slug}`}>{title}</Link>
            </h2>
            <time dateTime={date}>{formatDate(date)}</time>
            {summary ? <p>{summary}</p> : null}
          </li>
        ))}
      </ul>
    </main>
  );
}
