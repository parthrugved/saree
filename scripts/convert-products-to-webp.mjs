import fs from "node:fs";
import dns from "node:dns";
import mongoose from "mongoose";
import sharp from "sharp";

const MAX_DIMENSION = 1200;
const WEBP_QUALITY = 80;

function readMongoUri() {
  if (process.env.MONGODB_URI) return process.env.MONGODB_URI;
  for (const file of [".env.local", ".env"]) {
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, "utf8");
    const match = text.match(/^MONGODB_URI=(.*)$/m);
    if (match) {
      return match[1].trim().replace(/^["']|["']$/g, "");
    }
  }
  return "";
}

async function connect(uri) {
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  } catch (err) {
    if (
      uri.startsWith("mongodb+srv://") &&
      err instanceof Error &&
      /querySrv|ENOTFOUND|ESERVFAIL|ETIMEOUT/.test(err.message)
    ) {
      dns.setServers(["8.8.8.8", "1.1.1.1"]);
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
    } else {
      throw err;
    }
  }
}

async function main() {
  const uri = readMongoUri();
  if (!uri) {
    console.error("MONGODB_URI is not configured.");
    process.exit(1);
  }

  await connect(uri);
  const col = mongoose.connection.db.collection("products");
  const docs = await col.find({}).toArray();

  let convertedCount = 0;
  let skippedCount = 0;
  let origTotalBytes = 0;
  let newTotalBytes = 0;

  for (const doc of docs) {
    const images = Array.isArray(doc.images) ? doc.images : [];
    let changed = false;
    const updatedImages = [];

    for (const raw of images) {
      if (typeof raw !== "string" || !raw.startsWith("data:image/")) {
        updatedImages.push(raw);
        continue;
      }

      origTotalBytes += raw.length;
      const match = raw.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
      if (!match) {
        newTotalBytes += raw.length;
        updatedImages.push(raw);
        skippedCount++;
        continue;
      }

      const mime = match[1].toLowerCase();
      const inputBuffer = Buffer.from(match[2], "base64");
      const meta = await sharp(inputBuffer).metadata();

      // Skip already-WebP images that are already within the dimension limit
      if (
        mime === "image/webp" &&
        (meta.width ?? 0) <= MAX_DIMENSION &&
        (meta.height ?? 0) <= MAX_DIMENSION
      ) {
        newTotalBytes += raw.length;
        updatedImages.push(raw);
        skippedCount++;
        continue;
      }

      const webpBuffer = await sharp(inputBuffer)
        .rotate()
        .resize({
          width: MAX_DIMENSION,
          height: MAX_DIMENSION,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: WEBP_QUALITY, effort: 4 })
        .toBuffer();

      const webpDataUrl = `data:image/webp;base64,${webpBuffer.toString("base64")}`;
      newTotalBytes += webpDataUrl.length;
      updatedImages.push(webpDataUrl);
      changed = true;
      convertedCount++;
    }

    if (changed) {
      await col.updateOne(
        { _id: doc._id },
        { $set: { images: updatedImages, updatedAt: new Date() } }
      );
      console.log(`Converted product: ${doc._id} (${doc.title})`);
    }
  }

  console.log("---");
  console.log(`Total products scanned: ${docs.length}`);
  console.log(`Images converted to WebP: ${convertedCount}`);
  console.log(`Images skipped (already WebP & sized): ${skippedCount}`);
  console.log(
    `Total base64 size: ${(origTotalBytes / 1024 / 1024).toFixed(2)} MB -> ${(newTotalBytes / 1024 / 1024).toFixed(2)} MB (${origTotalBytes > 0 ? (((origTotalBytes - newTotalBytes) / origTotalBytes) * 100).toFixed(1) : "0"}% smaller)`
  );

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error("Conversion failed:", err);
  process.exit(1);
});
