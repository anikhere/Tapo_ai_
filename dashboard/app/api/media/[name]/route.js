import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../../../../lib/db";

export async function GET(req, { params }) {
  const { name } = await params;
  if (!/^event_\d+\.(jpg|mp4)$/.test(name)) return new Response("Not found", { status: 404 });
  const file = path.join(ROOT, "media", name);
  if (!fs.existsSync(file)) return new Response("Not found", { status: 404 });

  const data = fs.readFileSync(file);
  const headers = {
    "Content-Type": name.endsWith(".mp4") ? "video/mp4" : "image/jpeg",
    "Accept-Ranges": "bytes",
  };
  // Range support lets the video seek
  const range = req.headers.get("range")?.match(/bytes=(\d+)-(\d*)/);
  if (!range) return new Response(data, { headers });
  const start = Number(range[1]);
  const end = Math.min(range[2] ? Number(range[2]) : data.length - 1, data.length - 1);
  if (start > end) return new Response(null, { status: 416 });
  headers["Content-Range"] = `bytes ${start}-${end}/${data.length}`;
  return new Response(data.subarray(start, end + 1), { status: 206, headers });
}
