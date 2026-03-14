import { apiFetch } from "@/lib/api/http";

/* Student pricing: /students/*. A verification is confirmed by an independent verifier on its own form; the server keeps only the outcome and puts the student discount on checkout. */

export type StudentState = {
  /* Whether a verification can be started on this server. */
  available: boolean;
  status: "none" | "pending" | "verified" | "expired";
  verified_until: string | null;
  /* Whether Verify starts a new verification now: never verified, lapsed, or within two weeks of lapsing. */
  can_verify: boolean;
  verifier: string | null;
};

export const readStudent = (signal?: AbortSignal) => apiFetch<StudentState>("/students/me", { signal });

/* Starts a verification: `url` is the verifier's form to open, or null when it was decided at once. */
export const startStudentVerification = () => apiFetch<StudentState & { url: string | null }>("/students/verify", { method: "POST" });

/* Records the verification the verifier's form sent the person back with. */
export const confirmStudentVerification = (verificationId: string) => apiFetch<StudentState>("/students/confirm", { method: "POST", body: { verification_id: verificationId } });
