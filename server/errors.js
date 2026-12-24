// An error whose message is meant for the player.
export class ApiError extends Error {
  constructor(status, code, msg, retryAfter = 0) {
    super(msg);
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter; // seconds
  }
}

export function waitText(seconds) {
  if (seconds < 90) return `${Math.max(1, Math.ceil(seconds))} seconds`;
  return `${Math.ceil(seconds / 60)} minutes`;
}
