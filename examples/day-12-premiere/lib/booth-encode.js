import { encoderLibraries } from './encoder-libraries.js';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { execFile } from "node:child_process";
import {
  mkdir,
  mkdtemp,
  readFile,
  writeFile,
  rm,
  readdir,
  stat,
} from "node:fs/promises";
import { join, basename } from "node:path";
import { LIMITS, fault } from "./booth-domain.js";
const exec = async (command, args, options) => {
  const libraries = await encoderLibraries();
  return new Promise((resolve, reject) => {
    execFile(command, args, { ...options, env: { ...process.env, LD_LIBRARY_PATH: libraries, PATH: fileURLToPath(new URL("./encoder/bin/", import.meta.url)) + ":" + (process.env.PATH || "/usr/bin:/bin") } }, (error, stdout, stderr) =>
      error ? reject(error) : resolve({ stdout, stderr }),
    );
  });
};
const root = () =>
  join(process.env.ROOTPATH || tmpdir(), "booth-temp");
export async function cleanTemp() {
  await mkdir(root(), { recursive: true, mode: 0o700 });
  for (const name of await readdir(root())) {
    if (!name.startsWith("clip-")) continue;
    const path = join(root(), name);
    if (Date.now() - (await stat(path)).mtimeMs > 300000)
      await rm(path, { recursive: true, force: true });
  }
}
async function thumbnailFile(input, dir) {
  const output = join(dir, "thumbnail.jpg");
  await exec(
    process.env.BOOTH_FFMPEG || "ffmpeg",
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-nostdin",
      "-threads",
      "1",
      "-protocol_whitelist",
      "file,pipe",
      "-i",
      input,
      "-vf",
      "thumbnail=24,scale=240:240",
      "-frames:v",
      "1",
      "-q:v",
      "6",
      "-threads",
      "1",
      "-y",
      output,
    ],
    { name: "booth-thumb-" + basename(dir), timeout: 15000, maxBuffer: 65536 },
  );
  const thumbnail = await readFile(output);
  if (!thumbnail.length || thumbnail.length > 40000)
    throw fault("The clip thumbnail could not fit in the booth.", 422);
  return thumbnail;
}
export async function makeThumbnail(bytes) {
  await mkdir(root(), { recursive: true, mode: 0o700 });
  const dir = await mkdtemp(join(root(), "clip-"));
  try {
    const input = join(dir, "clip.mp4");
    await writeFile(input, bytes, { mode: 0o600 });
    return await thumbnailFile(input, dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
export async function encodeClip(bytes, type) {
  if (!bytes.length || bytes.length > LIMITS.sourceBytes)
    throw fault("Record a clip smaller than 4 MB.", 413);
  if (!["video/webm", "video/mp4"].includes(type))
    throw fault("This browser’s recording format is not supported.", 415);
  await mkdir(root(), { recursive: true, mode: 0o700 });
  const dir = await mkdtemp(join(root(), "clip-"));
  try {
    const input = join(dir, "source"),
      output = join(dir, "clip.mp4");
    await writeFile(input, bytes, { mode: 0o600 });
    const demuxer = type === "video/webm" ? "matroska" : "mov";
    const { stdout } = await exec(
      process.env.BOOTH_FFPROBE || "ffprobe",
      [
        "-v",
        "error",
        "-protocol_whitelist",
        "file,pipe",
        "-f",
        demuxer,
        "-show_streams",
        "-show_format",
        "-of",
        "json",
        input,
      ],
      { name: "booth-probe", timeout: 10000, maxBuffer: 65536 },
    );
    const info = JSON.parse(stdout),
      video = info.streams.find((s) => s.codec_type === "video");
    if (
      !video ||
      !["vp8", "vp9", "h264", "av1"].includes(video.codec_name) ||
      video.width > 1920 ||
      video.height > 1920 ||
      video.width * video.height > 2073600
    )
      throw fault("Use a camera recording at 1080p or below.");
    const duration = Number(info.format.duration);
    if (Number.isFinite(duration) && duration > 10.75)
      throw fault("The booth accepts recordings up to ten seconds.");
    await exec(
      process.env.BOOTH_FFMPEG || "ffmpeg",
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-nostdin",
        "-threads",
        "1",
        "-protocol_whitelist",
        "file,pipe",
        "-f",
        demuxer,
        "-i",
        input,
        "-t",
        "10",
        "-map",
        "0:v:0",
        "-map",
        "0:a:0?",
        "-vf",
        "scale=360:360:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=360:360:(ow-iw)/2:(oh-ih)/2:color=0x20152f,fps=24",
        "-c:v",
        "libx264",
        "-threads",
        "1",
        "-preset",
        "veryfast",
        "-pix_fmt",
        "yuv420p",
        "-b:v",
        "400k",
        "-maxrate",
        "500k",
        "-bufsize",
        "500k",
        "-c:a",
        "aac",
        "-b:a",
        "48k",
        "-ac",
        "1",
        "-map_metadata",
        "-1",
        "-movflags",
        "+faststart",
        "-y",
        output,
      ],
      { name: "booth-encode", timeout: 60000, maxBuffer: 65536 },
    );
    const result = await readFile(output);
    if (!result.length || result.length > LIMITS.outputBytes)
      throw fault(
        "This recording could not fit in the booth. Try a simpler scene.",
        413,
      );
    return { video: result, thumbnail: await thumbnailFile(output, dir) };
  } catch (e) {
    if (e.statusCode) throw e;
    console.error(
      "Booth encoder failed:",
      e.code || e.name,
      String(e.stderr || e.message).slice(0, 1200),
    );
    throw fault(
      "The booth could not process that recording. Please try again.",
      422,
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
