import { getAiConfig } from "../config";
import type { AiSettings } from "./map";

// 把服务端 AI 配置转成阅读地图需要的设置。
// 地图一张图要调用模型 9 次以上，DeepSeek 的 V4 模型默认带 reasoning，
// 必须在每次请求里显式关闭，否则单图耗时会从半分钟膨胀到十几分钟。
export function getMapAiSettings(): AiSettings {
  const config = getAiConfig();
  if (!config.configured) {
    throw new Error("未配置 AI_API_KEY 或 DEEPSEEK_API_KEY（见 README 的 AI 配置）");
  }
  return {
    provider: config.provider,
    key: config.key,
    model: config.model,
    url: config.url,
  };
}
