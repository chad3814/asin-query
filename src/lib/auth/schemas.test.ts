import { describe, expect, it } from "vitest";
import { signInSchema, signUpSchema } from "./schemas";

describe("auth schemas", () => {
  it("normalizes email and treats a blank name as absent", () => {
    const result = signUpSchema.safeParse({
      name: "   ",
      email: "  Reader@Example.COM ",
      password: "a-long-password",
      confirmPassword: "a-long-password",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBe("reader@example.com");
      expect(result.data.name).toBeNull();
    }
  });

  it("rejects mismatched passwords", () => {
    const result = signUpSchema.safeParse({
      name: "Reader",
      email: "reader@example.com",
      password: "a-long-password",
      confirmPassword: "a-different-password",
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe("The passwords do not match.");
    }
  });

  it("rejects invalid emails, short passwords, and long passwords", () => {
    expect(
      signUpSchema.safeParse({
        name: "Reader",
        email: "not-an-email",
        password: "a-long-password",
        confirmPassword: "a-long-password",
      }).success,
    ).toBe(false);
    expect(
      signUpSchema.safeParse({
        name: "Reader",
        email: "reader@example.com",
        password: "short",
        confirmPassword: "short",
      }).success,
    ).toBe(false);
    expect(
      signInSchema.safeParse({
        email: "reader@example.com",
        password: "x".repeat(129),
      }).success,
    ).toBe(false);
  });

  it("normalizes the email for sign-in", () => {
    const result = signInSchema.safeParse({
      email: "  Reader@Example.com ",
      password: "password",
    });
    expect(result.success && result.data.email).toBe("reader@example.com");
  });
});
