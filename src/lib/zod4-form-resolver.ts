import type { FieldErrors, FieldValues, Resolver } from 'react-hook-form';
import type { ZodType } from 'zod';

// The installed @hookform/resolvers v3 expects Zod 3-style errors, while the
// application uses Zod 4. Map Zod 4 issues to RHF field errors instead.
export function zod4FormResolver<TFormValues extends FieldValues>(
  schema: ZodType,
): Resolver<TFormValues> {
  return async (formValues) => {
    const parsed = await schema.safeParseAsync(formValues);
    if (parsed.success) {
      return { values: { ...formValues, ...(parsed.data as Record<string, unknown>) } as TFormValues, errors: {} };
    }

    const errors: Record<string, { type: string; message: string }> = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (typeof field === 'string' && !errors[field]) {
        errors[field] = { type: issue.code, message: issue.message };
      }
    }
    return { values: {}, errors: errors as FieldErrors<TFormValues> };
  };
}
