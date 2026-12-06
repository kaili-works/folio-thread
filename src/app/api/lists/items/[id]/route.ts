import { withRequestLog } from "@/lib/observability";
import { NextResponse } from "next/server";
import { ApiError, requireUser } from "@/lib/auth";
import { createAdminSupabase } from "@/lib/supabase/server";
import { errorResponse } from "@/lib/api-response";

type Context = { params: Promise<{ id: string }> };

// 手动把书单条目绑定到本人书库中的一本书（或取消绑定）
async function handlePATCH(req: Request, { params }: Context) {
  try {
    const { id } = await params;
    const user = await requireUser();

    const body = await req.json().catch(() => null);
    const documentId = body?.document_id;
    if (documentId !== null && documentId !== undefined && typeof documentId !== "string") {
      throw new ApiError(400, "参数不完整");
    }

    const admin = createAdminSupabase();

    // 归属校验：书单条目 → 书单 → 用户
    const { data: item } = await admin
      .from("list_items")
      .select("id, reading_list_id")
      .eq("id", id)
      .is("deleted_at", null)
      .maybeSingle();
    if (!item) throw new ApiError(404, "书单条目不存在");

    const { data: list } = await admin
      .from("reading_lists")
      .select("id")
      .eq("id", item.reading_list_id)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!list) throw new ApiError(403, "无权访问该书单");

    // 只能绑定本人书库里的书
    if (documentId) {
      const { data: doc } = await admin
        .from("documents")
        .select("id")
        .eq("id", documentId)
        .eq("owner_id", user.id)
        .maybeSingle();
      if (!doc) throw new ApiError(403, "无权访问这本书");
    }

    const { data: updated, error } = await admin
      .from("list_items")
      .update({
        document_id: documentId || null,
        matched_document_id: documentId || null,
        availability: documentId ? "readable" : "pending_supplement",
      })
      .eq("id", item.id)
      .select("id, document_id, availability")
      .single();

    if (error || !updated) {
      throw new ApiError(500, `更新失败：${error?.message ?? "未知错误"}`);
    }

    return NextResponse.json({ item: updated });
  } catch (e) {
    return errorResponse(e);
  }
}

export const PATCH = withRequestLog("lists/items/[id]", handlePATCH);
