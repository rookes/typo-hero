/** Text for the eye: spaces on their own get a sign, since they would look like nothing. */
export const visible = (text: string): string => (text.trim() ? text : "␣".repeat(text.length));
