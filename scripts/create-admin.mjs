import dns from "node:dns";
import fs from "fs";
import path from "path";
import readline from "readline/promises";
import { stdin as input, stdout as output } from "process";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

const hadEnvMongoUri = Boolean(process.env.MONGODB_URI);
loadEnvFile(path.resolve(process.cwd(), ".env.local"));
loadEnvFile(path.resolve(process.cwd(), ".env"));

const UserSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    password: { type: String },
    role: { type: String, default: "user", enum: ["user", "admin"] },
  },
  { timestamps: true }
);

const User = mongoose.models.User || mongoose.model("User", UserSchema);

function getSafeMongoHost(uri) {
  try {
    const parsed = new URL(uri);
    return `${parsed.host}${parsed.pathname}`;
  } catch {
    return "(invalid URI)";
  }
}

async function main() {
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) {
    console.error("Error: MONGODB_URI is not defined in .env.local or environment.");
    process.exit(1);
  }

  let email = process.argv[2] || process.env.ADMIN_EMAIL || "";
  let password = process.argv[3] || process.env.ADMIN_PASSWORD || "";
  let name = process.argv[4] || process.env.ADMIN_NAME || "Admin";

  if (!email || !password) {
    const rl = readline.createInterface({ input, output });
    try {
      if (!email) {
        email = await rl.question("Admin email: ");
      }
      if (!password) {
        password = await rl.question("Admin password (min 8 chars): ");
      }
      if (!process.argv[4] && !process.env.ADMIN_NAME) {
        const enteredName = await rl.question("Admin name [Admin]: ");
        if (enteredName.trim()) {
          name = enteredName.trim();
        }
      }
    } finally {
      rl.close();
    }
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    console.error("Error: Please provide a valid email address.");
    process.exit(1);
  }

  if (password.length < 8 || password.length > 128) {
    console.error("Error: Password must be between 8 and 128 characters.");
    process.exit(1);
  }

  console.log(
    `Connecting to MongoDB (${getSafeMongoHost(mongoUri)}, source: ${
      hadEnvMongoUri ? "shell env" : ".env.local"
    })...`
  );
  try {
    await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (mongoUri.startsWith("mongodb+srv://") && msg.includes("querySrv")) {
      dns.setServers(["8.8.8.8", "1.1.1.1"]);
      await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
    } else {
      throw error;
    }
  }

  const hashedPassword = await bcrypt.hash(password, 12);

  await User.findOneAndUpdate(
    { email: normalizedEmail },
    {
      $set: {
        name: name.trim() || "Admin",
        email: normalizedEmail,
        password: hashedPassword,
        role: "admin",
      },
    },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  );

  console.log(`Admin account ready for ${normalizedEmail} (role: admin).`);
  await mongoose.disconnect();
}

main().catch(async (error) => {
  const msg = error instanceof Error ? error.message : String(error);
  console.error("Failed to create admin user:", msg);
  if (hadEnvMongoUri && msg.includes("ENOTFOUND")) {
    console.error(
      "Hint: MONGODB_URI is already set in your shell environment, overriding .env.local. Run `unset MONGODB_URI` and try again."
    );
  }
  try {
    await mongoose.disconnect();
  } catch {
    // Ignore disconnect cleanup errors
  }
  process.exit(1);
});
