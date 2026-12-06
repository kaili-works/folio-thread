import { readdir, readFile, mkdir, rename } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { parseEpub } from "../src/lib/epub/parser";
import { uploadBookMedia, STORAGE_BUCKET } from "../src/lib/book-media";

const BUCKET = STORAGE_BUCKET;
const PARSE_VERSION = 1;

// 独立脚本不会自动加载 .env，这里手动读一下
try {
  const envContent = readFileSync(".env", "utf-8");
  for (const line of envContent.split("\n")) {
    const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
    if (m) process.env[m[1]] = m[2].trim();
  }
} catch {
  // 没有 .env 就忽略，改用系统环境变量
}

type Params = { dir: string; ownerId: string; email: string };

function parseArgs(argv: string[]): Params {
  let dir = "";
  let ownerId = process.env.IMPORT_OWNER_ID ?? "";
  let email = "";
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--email" || arg === "-e") {
      email = argv[i + 1] ?? "";
      i += 1;
    } else if (!dir) {
      dir = arg;
    } else if (!ownerId) {
      ownerId = arg;
    }
  }
  return { dir, ownerId, email };
}

// 递归找 EPUB：跳过隐藏文件与归档目录 done/
async function findEpubs(dir: string, out: string[] = []): Promise<string[]> {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "done") continue;
      await findEpubs(full, out);
    } else if (entry.name.toLowerCase().endsWith(".epub")) {
      out.push(full);
    }
  }
  return out;
}

async function main() {
  const { dir, ownerId: ownerArg, email } = parseArgs(process.argv.slice(2));
  if (!dir) {
    console.error("用法:");
    console.error("  npm run import -- <目录路径> <owner_user_id>");
    console.error("  npm run import -- <目录路径> --email <账号邮箱>");
    console.error('例如: npm run import -- "D:\\Books" --email you@example.com');
    process.exit(1);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error(
      "请在 .env 里配置 NEXT_PUBLIC_SUPABASE_URL 和 SUPABASE_SERVICE_ROLE_KEY",
    );
    process.exit(1);
  }

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let ownerId = ownerArg;
  if (!ownerId && email) {
    // 按邮箱查账号：自助部署一般只有几个账号，分页查找足够
    const target = email.trim().toLowerCase();
    const perPage = 200;
    for (let page = 1; page <= 50; page += 1) {
      const { data, error } = await supabase.auth.admin.listUsers({
        page,
        perPage,
      });
      if (error) throw error;
      const users = data?.users ?? [];
      const hit = users.find(
        (user) => (user.email ?? "").toLowerCase() === target,
      );
      if (hit) ownerId = hit.id;
      if (ownerId || users.length < perPage) break;
    }
    if (!ownerId) {
      console.error(`找不到邮箱对应的账号：${email}`);
      process.exit(1);
    }
    console.log(`账号 ${email} → ${ownerId}`);
  }
  if (!ownerId) {
    console.error("缺少 owner：请传 user id、--email，或设置 IMPORT_OWNER_ID");
    process.exit(1);
  }

  const files = await findEpubs(dir);
  if (files.length === 0) {
    console.log(`${dir} 下没有找到 EPUB（已跳过 done/ 与隐藏文件）`);
    return;
  }
  console.log(`找到 ${files.length} 本 EPUB\n`);

  let ok = 0;
  let fail = 0;
  let dup = 0;

  for (let index = 0; index < files.length; index += 1) {
    const filePath = files[index];
    const rel = relative(dir, filePath);
    try {
      const buffer = await readFile(filePath);
      const fileHash = createHash("sha256").update(buffer).digest("hex");

      // 去重：同一所有者同一文件已入库则跳过（不同账号互不影响）
      const { data: existing } = await supabase
        .from("documents")
        .select("id")
        .eq("owner_id", ownerId)
        .eq("file_hash", fileHash)
        .limit(1)
        .maybeSingle();
      if (existing) {
        dup += 1;
        console.log(`⏭️ [${index + 1}/${files.length}] ${rel} 已存在，跳过`);
        continue;
      }

      const book = await parseEpub(buffer);

      const { data: doc, error: docErr } = await supabase
        .from("documents")
        .insert({
          owner_id: ownerId,
          title: book.title,
          author: book.author,
          description: book.description,
          language: book.language,
          file_hash: fileHash,
          parse_version: PARSE_VERSION,
          total_words_original: book.total_words,
        })
        .select()
        .single();
      if (docErr || !doc) throw docErr ?? new Error("写入 documents 失败");

      const basePath = `users/${ownerId}/${doc.id}`;
      const storagePath = `${basePath}/book.epub`;
      const { error: upErr } = await supabase.storage
        .from(BUCKET)
        .upload(storagePath, buffer, {
          contentType: "application/epub+zip",
          upsert: true,
        });
      if (upErr) throw upErr;
      await supabase
        .from("documents")
        .update({ file_path: storagePath })
        .eq("id", doc.id);

      const { coverPath, imagePathByKey } = await uploadBookMedia(
        supabase,
        BUCKET,
        basePath,
        book,
      );
      if (coverPath) {
        await supabase
          .from("documents")
          .update({ cover_url: coverPath })
          .eq("id", doc.id);
      }

      const { data: chapters, error: chErr } = await supabase
        .from("chapters")
        .insert(
          book.chapters.map((c) => ({
            document_id: doc.id,
            order_index: c.order_index,
            title: c.title,
            word_count_original: c.word_count,
            depth: c.depth,
          })),
        )
        .select("id, order_index");
      if (chErr || !chapters) throw chErr ?? new Error("写入 chapters 失败");

      const chapterIdByOrder = new Map(
        chapters.map((c) => [c.order_index, c.id]),
      );
      const rows = [];
      for (const c of book.chapters) {
        const cid = chapterIdByOrder.get(c.order_index);
        for (const p of c.paragraphs) {
          rows.push({
            chapter_id: cid,
            order_index: p.order_index,
            text_original: p.text,
            word_count_original: p.word_count,
            block_type: p.block_type,
            text_html: p.html || null,
            image_path: p.image_key
              ? (imagePathByKey.get(p.image_key) ?? null)
              : null,
          });
        }
      }
      for (let i = 0; i < rows.length; i += 500) {
        const { error: pErr } = await supabase
          .from("paragraphs")
          .insert(rows.slice(i, i + 500));
        if (pErr) throw pErr;
      }

      // 归档：保留相对路径移入 done/，避免不同子目录的同名文件互相覆盖
      const dest = join(dir, "done", rel);
      await mkdir(dirname(dest), { recursive: true });
      await rename(filePath, dest);

      ok += 1;
      console.log(
        `✅ [${index + 1}/${files.length}] ${rel} → 《${book.title}》 ${book.chapter_count} 章 / ${book.paragraph_count} 段`,
      );
    } catch (e: any) {
      fail += 1;
      console.error(`❌ [${index + 1}/${files.length}] ${rel} 失败: ${e?.message ?? e}`);
    }
  }

  console.log(`\n完成：成功 ${ok} 本，失败 ${fail} 本，跳过重复 ${dup} 本`);
}

main();
