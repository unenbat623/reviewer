import { type Category, type Item } from "@/lib/api";
import { serverApi } from "@/lib/server-api";
import { ItemCard } from "@/components/ItemCard";

export const dynamic = "force-dynamic";

export default async function CategoryPage({ params }: { params: Promise<{ category: string }> }) {
  const { category } = await params;
  const [categories, items] = await Promise.all([
    serverApi<Category[]>("/categories"),
    serverApi<Item[]>(`/items?category=${category}&sort=top&limit=48`),
  ]);
  const cat = categories.find((c) => c.slug === category);

  return (
    <div>
      <h1 className="mb-1 font-display text-3xl">
        {cat?.icon} {cat?.name ?? category}
      </h1>
      <p className="mb-6 text-sm text-muted tabular-nums">{items.length} items · ranked by weighted rating</p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item, i) => (
          <ItemCard key={item.id} item={item} delay={i * 60} />
        ))}
      </div>
    </div>
  );
}
