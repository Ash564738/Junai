import { ContentBrowser } from "@/components/content-browser";

export const dynamic = "force-dynamic";

export default async function SearchPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  return (
    <ContentBrowser
      title="Kết quả tìm kiếm"
      description="Tìm kiếm và lọc truyện, tác giả, thể loại và tags trong thư viện Junai."
      searchParams={params}
    />
  );
}
