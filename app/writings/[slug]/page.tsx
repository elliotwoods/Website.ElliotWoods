import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatDate, getWriting, writings } from "@/lib/writings";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export const generateStaticParams = () => writings.map(({ slug }) => ({ slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const writing = getWriting((await params).slug);
  if (!writing) return {};
  const { slug, title, description, date, image } = writing;
  return {
    title,
    description,
    alternates: { canonical: `/writings/${slug}` },
    openGraph: {
      title,
      description,
      type: "article",
      url: `/writings/${slug}`,
      publishedTime: date,
      authors: ["Elliot Woods"],
      ...(image ? { images: [image] } : {})
    },
    twitter: { card: image ? "summary_large_image" : "summary" }
  };
}

export default async function WritingPage({ params }: Props) {
  const writing = getWriting((await params).slug);
  if (!writing) notFound();
  return (
    <main className="writings">
      <article>
        <h1>{writing.title}</h1>
        <time dateTime={writing.date}>{formatDate(writing.date)}</time>
        <div className="article-body" dangerouslySetInnerHTML={{ __html: writing.html }} />
      </article>
      <p className="article-back">
        <Link href="/writings">All writings</Link>
      </p>
    </main>
  );
}
