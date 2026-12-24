import { parentPort, workerData } from "node:worker_threads";
import { getDocumentProxy } from "unpdf";

const { data, maxPages, maxCharacters } = workerData as { data: Uint8Array; maxPages: number; maxCharacters: number };

try {
  const pdf = await getDocumentProxy(data);
  if (pdf.numPages > maxPages) {
    parentPort!.postMessage({ error: "TOO_MANY_PAGES" });
  } else {
    let text = "";
    for (let number = 1; number <= pdf.numPages && text.length < maxCharacters; number++) {
      const { items } = await (await pdf.getPage(number)).getTextContent();
      for (const item of items) if ("str" in item) text += item.str + (item.hasEOL ? "\n" : "");
      text += "\n";
    }
    parentPort!.postMessage({ text });
  }
} catch (error) {
  parentPort!.postMessage({ error: (error as Error).name === "PasswordException" ? "ENCRYPTED" : "UNREADABLE" });
}
