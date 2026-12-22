import type { Word } from "@west/shared/core/place";
import type { Box } from "@west/shared/core/screen";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { createWorker } from "tesseract.js";

/** The reader runs beside the app, which can't open files packed inside it. */
const unpacked = (path: string) => path.replace(/app\.asar(?=[\\/])/, "app.asar.unpacked");
const TOO_LONG = 9_000;

/** Reads the words off a picture, on this computer. Empty when it can't: then the AI's own guess of the places is used. */
export async function readWords(picture: Buffer, width: number, height: number): Promise<Word[][]> {
  const find = createRequire(import.meta.url).resolve;
  let worker: Awaited<ReturnType<typeof createWorker>> | undefined, timer: NodeJS.Timeout | undefined;
  const read = async (): Promise<Word[][]> => {
    worker = await createWorker("eng", 1, {
      workerPath: unpacked(join(dirname(find("tesseract.js/package.json")), "src/worker-script/node/index.js")),
      langPath: unpacked(join(dirname(find("@tesseract.js-data/eng/package.json")), "4.0.0_best_int")),
      cacheMethod: "none",
      errorHandler: () => {},
    });
    const { data } = await worker.recognize(picture, {}, { blocks: true, text: false });
    const place = ({ x0, y0, x1, y1 }: { x0: number; y0: number; x1: number; y1: number }): Box => ({ left: (x0 / width) * 1000, top: (y0 / height) * 1000, right: (x1 / width) * 1000, bottom: (y1 / height) * 1000 });
    return (data.blocks ?? []).flatMap(block => block.paragraphs.flatMap(paragraph => paragraph.lines.map(line => line.words.map(word => ({ text: word.text, box: place(word.bbox) })))));
  };
  try {
    return await Promise.race([read(), new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("too long")), TOO_LONG); })]);
  } catch { return []; } finally { clearTimeout(timer); void worker?.terminate().catch(() => {}); }
}
