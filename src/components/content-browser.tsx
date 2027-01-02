import prisma from "@/lib/prisma";
import { ContentList, CONTENT_TYPE_LABELS } from "@/components/content-list";
import {
  CONTENT_PAGE_SIZES,
  firstParam,
  makeContentPageHref,
  parseContentPage,
  parseContentPageSize,
  parseContentSort,
  type ContentSearchParams,
} from "@/lib/content-query";

export { CONTENT_TYPE_LABELS };

export function badgeClass(type: string) {
  return type === "TRUYEN_CHU" ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20" : "bg-zinc-100 text-zinc-600 ring-zinc-500/20";
}

export async function ContentBrowser({
  title,
  description,
  defaultType,
  searchParams,
}: {
  title: string;
  description: string;
  searchParams?: ContentSearchParams;
  defaultType?: string;
}) {
  const params: ContentSearchParams = searchParams ?? {};
  const query = firstParam(params.q).slice(0, 100);
  const selectedType = defaultType ?? firstParam(params.type);
  const status = firstParam(params.status).slice(0, 80);
  const author = firstParam(params.author).slice(0, 100);
  const genre = firstParam(params.genre).slice(0, 80);
  const purity = firstParam(params.purity).slice(0, 80);
  const sort = parseContentSort(firstParam(params.sort));
  const pageSize = parseContentPageSize(firstParam(params.pageSize));
  const requestedPage = parseContentPage(firstParam(params.page));
  const filters = [
    selectedType ? { type: selectedType } : undefined,
    status ? { status: { equals: status, mode: "insensitive" as const } } : undefined,
    author ? { author: { contains: author, mode: "insensitive" as const } } : undefined,
    genre ? { genres: { has: genre } } : undefined,
    purity ? { purityTags: { has: purity } } : undefined,
    query ? {
      OR: [
        { title: { contains: query, mode: "insensitive" as const } },
        { author: { contains: query, mode: "insensitive" as const } },
        { status: { contains: query, mode: "insensitive" as const } },
        { summary: { contains: query, mode: "insensitive" as const } },
        { genres: { has: query } },
        { purityTags: { has: query } },
        { warningTags: { has: query } },
      ],
    } : undefined,
  ].filter((filter) => filter !== undefined);
  const where = filters.length ? { AND: filters } : undefined;
  const [totalItems, statusRows] = await Promise.all([
    prisma.content.count({ where }),
    prisma.content.groupBy({
      by: ["status"],
      where: selectedType ? { type: selectedType, status: { not: null } } : { status: { not: null } },
      orderBy: { status: "asc" },
    }),
  ]);
  const availableStatuses = [...new Set(statusRows.map((row) => row.status?.trim()).filter((value): value is string => Boolean(value)))];
  if (status && !availableStatuses.includes(status)) availableStatuses.unshift(status);
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const orderBy = sort === "az"
    ? [{ title: "asc" as const }, { id: "asc" as const }]
    : sort === "za"
      ? [{ title: "desc" as const }, { id: "desc" as const }]
      : sort === "author"
        ? [{ author: "asc" as const }, { id: "asc" as const }]
        : [{ updatedAt: "desc" as const }, { id: "desc" as const }];
  const items = await prisma.content.findMany({
    where,
    orderBy,
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: {
      id: true,
      title: true,
      type: true,
      imageUrl: true,
      purityTags: true,
      status: true,
      genres: true,
      author: true,
    },
  });

  return (
    <section className="space-y-6">
      <header className="mb-6 border-b border-line pb-6">
        <p className="eyebrow mb-2">THƯ VIỆN JUNAI</p>
        <h1 className="mb-3 text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="max-w-3xl text-sm leading-6 text-ink-muted">{description}</p>
        <p className="mt-4 text-xs text-ink-muted">{totalItems.toLocaleString("vi-VN")} tác phẩm</p>
      </header>
      <form method="get" className="rounded-3xl border border-line bg-surface p-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="sm:col-span-2">
            <span className="sr-only">Tìm tiêu đề, tác giả, thể loại hoặc tags</span>
            <input name="q" defaultValue={query} maxLength={100} placeholder="Tìm truyện, tác giả, thể loại…" className="field" />
          </label>
          {!defaultType && (
            <label>
              <span className="sr-only">Loại nội dung</span>
              <select name="type" defaultValue={selectedType} className="field">
                <option value="">Tất cả loại</option>
                {Object.entries(CONTENT_TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
          )}
          <label>
            <span className="sr-only">Tình trạng</span>
            <select name="status" defaultValue={status} className="field">
              <option value="">Tất cả tình trạng</option>
              {availableStatuses.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label>
            <span className="sr-only">Tác giả</span>
            <input name="author" defaultValue={author} maxLength={100} placeholder="Tác giả" className="field" />
          </label>
          <label>
            <span className="sr-only">Thể loại</span>
            <input name="genre" defaultValue={genre} maxLength={80} placeholder="Thể loại chính xác" className="field" />
          </label>
          <label>
            <span className="sr-only">Độ khiết</span>
            <input name="purity" defaultValue={purity} maxLength={80} placeholder="Độ khiết chính xác" className="field" />
          </label>
          <label>
            <span className="sr-only">Sắp xếp</span>
            <select name="sort" defaultValue={sort} className="field">
              <option value="updated">Mới cập nhật</option>
              <option value="az">Tên A–Z</option>
              <option value="za">Tên Z–A</option>
              <option value="author">Theo tác giả</option>
            </select>
          </label>
          <label>
            <span className="sr-only">Số kết quả mỗi trang</span>
            <select name="pageSize" defaultValue={String(pageSize)} className="field">
              {CONTENT_PAGE_SIZES.map((size) => <option key={size} value={size}>{size} mỗi trang</option>)}
            </select>
          </label>
          <button type="submit" className="button-primary justify-center">Áp dụng bộ lọc</button>
        </div>
      </form>
      <ContentList
        items={items.map((item) => ({
          id: item.id,
          title: item.title,
          type: item.type,
          imageUrl: item.imageUrl,
          purityTags: item.purityTags,
          status: item.status,
          genres: item.genres,
          author: item.author,
        }))}
      />
      <nav aria-label="Phân trang" className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="text-sm text-ink-muted">Trang {page} / {totalPages} · {totalItems.toLocaleString("vi-VN")} kết quả</p>
        <div className="flex gap-2">
          {page > 1 && <a className="button-secondary" href={makeContentPageHref(page - 1, { q: query, type: selectedType, status, author, genre, purity, sort, pageSize: String(pageSize) })}>Trang trước</a>}
          {page < totalPages && <a className="button-secondary" href={makeContentPageHref(page + 1, { q: query, type: selectedType, status, author, genre, purity, sort, pageSize: String(pageSize) })}>Trang sau</a>}
        </div>
      </nav>
    </section>
  );
}
