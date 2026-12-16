import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../../../../lib/db";
import { requireAuth } from "../../../../lib/auth";

export async function GET(req, { params }) {
  const authError = await requireAuth();
  if (authError) return authError;

  const { name } = await params;
  if (!/^event_\d+\.(jpg|mp4)$/.test(name)) {
    return new Response("Not found", { status: 404 });
  }

  const mediaRoot = path.resolve(ROOT, "media");
  const file = path.resolve(mediaRoot, name);
  if (!file.startsWith(mediaRoot + path.sep)) {
    return new Response("Forbidden", { status: 403 });
  }
  if (!fs.existsSync(file)) {
    return new Response("Not found", { status: 404 });
  }

  const data = fs.readFileSync(file);
  const url = new URL(req.url);
  const isDownload = url.searchParams.get("download") === "1";

  const headers = {
    "Content-Type": name.endsWith(".mp4") ? "video/mp4" : "image/jpeg",
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store",
  };
  if (isDownload) {
    headers["Content-Disposition"] = `attachment; filename="${name}"`;
  }

  // Range support lets the video seek
  const range = req.headers.get("range")?.match(/bytes=(\d+)-(\d*)/);
  if (!range) return new Response(data, { headers });
  const start = Number(range[1]);
  const end = Math.min(range[2] ? Number(range[2]) : data.length - 1, data.length - 1);
  if (start > end || start >= data.length) {
    return new Response(null, { status: 416 });
  }
  headers["Content-Range"] = `bytes ${start}-${end}/${data.length}`;
  headers["Content-Length"] = String(end - start + 1);
  return new Response(data.subarray(start, end + 1), { status: 206, headers });
}
