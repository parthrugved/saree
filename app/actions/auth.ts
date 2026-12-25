"use server";

import connectToDatabase from "@/lib/db";
import User from "@/models/User";
import bcrypt from "bcryptjs";

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

export async function registerUser(formData: FormData) {
  try {
    const nameValue = formData.get("name");
    const emailValue = formData.get("email");
    const passwordValue = formData.get("password");

    if (
      typeof nameValue !== "string" ||
      typeof emailValue !== "string" ||
      typeof passwordValue !== "string"
    ) {
      return { error: "Please provide all required fields." };
    }

    const name = nameValue.trim();
    const email = emailValue.trim().toLowerCase();
    const password = passwordValue;

    if (!name || !email || !password) {
      return { error: "Please provide all required fields." };
    }

    if (name.length < 2 || name.length > 100) {
      return { error: "Name must be between 2 and 100 characters." };
    }

    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { error: "Please enter a valid email address." };
    }

    if (password.length < 8) {
      return { error: "Password must be at least 8 characters long." };
    }

    if (password.length > 128) {
      return { error: "Password must be 128 characters or fewer." };
    }

    await connectToDatabase();

    const existingUser = await User.findOne({ email }).lean();
    if (existingUser) {
      return { error: "User already exists with this email." };
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = new User({
      name,
      email,
      password: hashedPassword,
      role: "user",
    });

    await newUser.save();

    return { success: true };
  } catch (error: unknown) {
    if (isDuplicateKeyError(error)) {
      return { error: "User already exists with this email." };
    }

    console.error("Registration error:", error);
    return { error: "Unable to create account. Please try again." };
  }
}
