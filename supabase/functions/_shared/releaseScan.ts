// The scan position is owned by the worker, not by the user-editable release
// cursor. Wrap once so every account eventually receives a turn.
export async function nextTrackedUserId(
  afterUserId: string | null,
  findAfter: (userId: string | null) => Promise<string | undefined>
) {
  return await findAfter(afterUserId) ??
    (afterUserId === null ? undefined : await findAfter(null));
}
