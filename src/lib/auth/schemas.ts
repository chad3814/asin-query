import { z } from "zod";

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Enter a valid email address.").max(254, "That email address is too long."));

const newPasswordSchema = z
  .string()
  .min(10, "Use a password with at least 10 characters.")
  .max(128, "Use a password with at most 128 characters.");

export const signUpSchema = z
  .object({
    name: z
      .string()
      .trim()
      .max(80, "Keep your name under 80 characters.")
      .transform((value) => (value.length > 0 ? value : null)),
    email: emailSchema,
    password: newPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "The passwords do not match.",
    path: ["confirmPassword"],
  });

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password.").max(128, "That password is too long."),
});

export type SignUpInput = z.infer<typeof signUpSchema>;
export type SignInInput = z.infer<typeof signInSchema>;

export function firstSchemaError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Check the form and try again.";
}
