import { describe, expect, it } from "vitest";
import { DUMMY_PASSWORD_HASH, hashPassword, verifyPassword } from "./password";

describe("password hashing", () => {
  it("hashes and verifies a password with scrypt", async () => {
    const hash = await hashPassword("correct horse battery staple");

    expect(hash).toMatch(/^scrypt\$32768\$8\$1\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$/);
    await expect(verifyPassword("correct horse battery staple", hash)).resolves.toBe(true);
    await expect(verifyPassword("wrong password", hash)).resolves.toBe(false);
  });

  it("uses a new salt for every hash", async () => {
    const [first, second] = await Promise.all([
      hashPassword("same password here"),
      hashPassword("same password here"),
    ]);

    expect(first).not.toBe(second);
    await expect(verifyPassword("same password here", first)).resolves.toBe(true);
    await expect(verifyPassword("same password here", second)).resolves.toBe(true);
  });

  it("rejects malformed or unsupported encoded hashes", async () => {
    await expect(verifyPassword("password", "not-a-hash")).resolves.toBe(false);
    await expect(verifyPassword("password", "bcrypt$10$salt$hash")).resolves.toBe(false);
    await expect(verifyPassword("password", "scrypt$1$8$1$c2FsdA$aGFzaA")).resolves.toBe(false);
    await expect(verifyPassword("password", "scrypt$999999999$8$1$c2FsdA$aGFzaA")).resolves.toBe(false);
  });

  it("keeps a valid dummy hash for timing-equalized failed sign-ins", async () => {
    await expect(verifyPassword("definitely not the password", DUMMY_PASSWORD_HASH)).resolves.toBe(
      false,
    );
  });
});
