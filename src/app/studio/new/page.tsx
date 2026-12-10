import Link from "next/link";
import { notFound } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { filmWhere } from "@/lib/film";
import { canWriteEditorial } from "@/lib/editorial";
import { EditorialForm } from "@/components/editorial-form";
import { createEditorial } from "../actions";

export default async function NewEditorial({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const user = await currentUser();
  if (!user || !canWriteEditorial(user.role)) notFound();
  const { notice } = await searchParams;
  const movies = await db.work.findMany({ where: filmWhere(), select: { id: true, title: true, releaseYear: true }, orderBy: { title: "asc" }, take: 250 });
  return <div className="container"><Link href="/studio">← Studio</Link><h1>Create editorial draft</h1>
    {notice === "invalid" && <p className="error" role="alert">Check the title, excerpt, body, movie and editorial score. Reviews require both a movie and score.</p>}
    <div className="panel"><EditorialForm action={createEditorial} movies={movies} /></div>
  </div>;
}
