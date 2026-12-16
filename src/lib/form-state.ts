export type FormState = {
  ok?: boolean;
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  /** One-time values returned by an action, e.g. freshly issued bearer URLs. */
  cardUrl?: string;
  shareUrl?: string;
  inviteUrl?: string;
};

export const initialFormState: FormState = {};
