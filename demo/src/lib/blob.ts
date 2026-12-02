// Uint8Array → Blob。TS 5.7 起 Uint8Array 带 ArrayBufferLike 泛型，
// 直接传给 Blob 构造器会报类型不兼容，这里复制到独立的 ArrayBuffer。
export function bytesToBlob(data: Uint8Array, type: string): Blob {
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  return new Blob([copy.buffer as ArrayBuffer], { type });
}
