"use client";

import { useState, type ReactNode } from "react";

type CommunityTab = "ratings" | "discussion";

export function CommunityTabs({ ratings, discussion }: { ratings: ReactNode; discussion: ReactNode }) {
  const [active, setActive] = useState<CommunityTab>("ratings");
  return <section id="community" className="mt-10">
    <div role="tablist" aria-label="Cộng đồng tác phẩm" className="mb-5 inline-flex rounded-full border border-line bg-paper p-1">
      <button id="ratings-tab" type="button" role="tab" aria-selected={active === "ratings"} aria-controls="ratings-panel" onClick={() => setActive("ratings")} className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${active === "ratings" ? "bg-surface text-ink shadow-sm" : "text-ink-muted hover:text-ink"}`}>Đánh giá</button>
      <button id="discussion-tab" type="button" role="tab" aria-selected={active === "discussion"} aria-controls="discussion-panel" onClick={() => setActive("discussion")} className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${active === "discussion" ? "bg-surface text-ink shadow-sm" : "text-ink-muted hover:text-ink"}`}>Thảo luận</button>
    </div>
    <div id="ratings-panel" role="tabpanel" aria-labelledby="ratings-tab" hidden={active !== "ratings"}>{active === "ratings" && ratings}</div>
    <div id="discussion-panel" role="tabpanel" aria-labelledby="discussion-tab" hidden={active !== "discussion"}>{active === "discussion" && discussion}</div>
  </section>;
}
