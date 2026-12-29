import data from "@/data/writings.json";

export type Writing = {
  slug: string;
  title: string;
  date: string;
  summary: string;
  description: string;
  image: string | null;
  html: string;
};

// Written newest first by scripts/snapshot.mjs.
export const writings: Writing[] = data.writings;

export const getWriting = (slug: string) => writings.find((item) => item.slug === slug);

export const formatDate = (date: string) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" }).format(new Date(date));
