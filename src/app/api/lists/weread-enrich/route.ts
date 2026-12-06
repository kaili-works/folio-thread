import { withRequestLog } from "@/lib/observability";
import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { ApiError, requireUser } from "@/lib/auth";
import { searchWeReadBook } from "@/lib/weread";
import { errorResponse } from "@/lib/api-response";

// 24 小时内查过但没找到的书不重复查询，避免每次进书单都打一遍网关
const RETRY_AFTER_MS = 24 * 60 * 60 * 1000;

// 给书单里「待补充」的书补查微信读书：命中写阅读链接，没命中写查询标记
async function handlePOST(request: Request) {
  const supabase = await createServerSupabase();
  try {
    await requireUser();
    const body = await request.json();
    const listId = body?.list_id as string | undefined;
    if (!listId) throw new ApiError(400, "缺少书单");

    const { data: items, error } = await supabase
      .from("list_items")
      .select("id, availability, candidate_metadata")
      .eq("reading_list_id", listId)
      .eq("availability", "pending_supplement")
      .is("deleted_at", null);
    if (error) throw new ApiError(500, `读取书单失败：${error.message}`);

    const targets = (items ?? []).filter((it: any) => {
      const meta = it.candidate_metadata;
      if (!meta?.title || meta?.weread) return false;
      const checkedAt = meta?.weread_checked_at;
      return !checkedAt || Date.now() - checkedAt > RETRY_AFTER_MS;
    });

    const results = await Promise.all(
      targets.map((it: any) =>
        searchWeReadBook(
          it.candidate_metadata.title,
          it.candidate_metadata.author ?? "",
        ),
      ),
    );

    let updated = 0;
    let notFound = 0;
    let disabled = 0;
    let failed = 0;
    await Promise.all(
      targets.map(async (it: any, i: number) => {
        const hit = results[i];
        if (hit.status === "disabled") {
          disabled += 1;
          return;
        }
        if (hit.status === "error") {
          failed += 1;
          return;
        }
        const nextMeta = {
          ...it.candidate_metadata,
          weread_checked: true,
          weread_checked_at: Date.now(),
          ...(hit.status === "found"
            ? {
                weread: {
                  bookId: hit.book.bookId,
                  readerLink: hit.book.readerLink,
                },
              }
            : {}),
        };
        const { error: updateErr } = await supabase
          .from("list_items")
          .update({ candidate_metadata: nextMeta })
          .eq("id", it.id);
        if (!updateErr) {
          if (hit.status === "found") updated += 1;
          else notFound += 1;
        }
      }),
    );

    return NextResponse.json({
      checked: targets.length,
      updated,
      notFound,
      disabled,
      failed,
    });
  } catch (e) {
    return errorResponse(e);
  }
}

export const POST = withRequestLog("lists/weread-enrich", handlePOST);
