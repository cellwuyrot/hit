import "dotenv/config";
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import { generateFeed } from "../src/lib/product-feeds";
import { validateFeedXml } from "../src/lib/feed-xml";
import type { FeedChannel } from "../src/lib/feed-report";

export async function saveFeed(channel: FeedChannel, options: {
  directory?: string; reportDirectory?: string;
  generate?: () => Promise<Awaited<ReturnType<typeof generateFeed>>>;
} = {}) {
  const { xml, count, report } = await (options.generate?.() ?? generateFeed(channel));
  const expected = report.products.filter(product => product.included).map(product => product.id);
  validateFeedXml(xml, channel, expected);
  if (count !== expected.length) throw new Error("Количество товаров не совпало с отчётом");
  if (createHash("sha256").update(xml).digest("hex") !== report.xmlSha256) throw new Error("XML не совпал с отчётом");
  const directory = options.directory || path.join(process.cwd(), "public");
  const reportDirectory = options.reportDirectory || path.join(process.cwd(), "var", "feed-reports");
  mkdirSync(directory, { recursive: true });
  mkdirSync(reportDirectory, { recursive: true });
  const target = path.join(directory, channel + "-feed.xml");
  const temporaryFile = target + "." + randomUUID() + ".tmp";
  const reportPath = path.join(reportDirectory, channel + "-" + report.xmlSha256 + ".json");
  const temporaryReport = reportPath + "." + randomUUID() + ".tmp";
  try {
    writeFileSync(temporaryFile, xml, { encoding: "utf-8", flag: "wx" });
    validateFeedXml(readFileSync(temporaryFile, "utf-8"), channel, expected);
    writeFileSync(temporaryReport, JSON.stringify(report, null, 2), { encoding: "utf-8", flag: "wx" });
    renameSync(temporaryReport, reportPath);
    renameSync(temporaryFile, target);
  } finally {
    rmSync(temporaryFile, { force: true });
    rmSync(temporaryReport, { force: true });
  }
  console.log('Feed saved: ' + target + ' (' + count + ' products; excluded ' + report.excluded + ')');
  console.log('Private report: ' + reportPath);
  return { target, reportPath, count };
}
