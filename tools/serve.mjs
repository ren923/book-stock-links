// 手元で確認するための簡易サーバー
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const PORT = 5173;
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".png": "image/png",
};

function fileFor(url) {
  const path = decodeURIComponent(url.split("?")[0]);
  const file = resolve(ROOT, "." + (path.endsWith("/") ? `${path}index.html` : path));
  // リポジトリの外と、.git などの隠しファイルは返さない
  const hidden = relative(ROOT, file).split(sep).some((part) => part.startsWith("."));
  return hidden ? null : file;
}

createServer(async (request, response) => {
  try {
    const file = fileFor(request.url);
    const body = await readFile(file);
    response.writeHead(200, {
      "Content-Type": TYPES[extname(file)] ?? "application/octet-stream",
      "Cache-Control": "no-store",
    });
    response.end(body);
  } catch {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not Found");
  }
}).listen(PORT, "127.0.0.1", () => console.log(`http://localhost:${PORT}`));
