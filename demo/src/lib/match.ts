import { listBooks, listItems, listThemes, updateItem } from "./db";

// 上传后自动匹配：把清单里「待补充」的书按书名绑定到书库中已上传的书。
// 只做保守匹配（书名归一化后相等或互相包含），有歧义时留给用户手动绑定。

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/[《》〈〉「」『』（）()\[\]【】·:：,，.。!！?？'"“”‘’\-—_/\s]/g, "");
}

export async function matchLibraryToItems(): Promise<number> {
  const [themes, books] = await Promise.all([listThemes(), listBooks()]);
  let matched = 0;

  for (const theme of themes) {
    const items = await listItems(theme.id);
    for (const item of items) {
      if (item.document_id) continue;

      const targets = [item.title.zh, item.title.en]
        .map(normalize)
        .filter((value) => value.length >= 4);
      if (targets.length === 0) continue;

      const candidates = books.filter((book) => {
        const title = normalize(book.title);
        if (!title) return false;
        return targets.some(
          (target) =>
            title === target ||
            (title.length >= 4 && target.includes(title)) ||
            (target.length >= 6 && title.includes(target)),
        );
      });

      if (candidates.length === 1) {
        await updateItem(item.id, { document_id: candidates[0].id });
        matched += 1;
      }
    }
  }

  return matched;
}
