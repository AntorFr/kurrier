export const SESSION_MAX_AGE = 60 * 60 * 24 * 30;

/**
 * Shared by the session cookie and the workspace-context cookies. They must
 * expire together: a live session without its workspace crashes every
 * dashboard page ("No workspace selected").
 */
export const sessionCookieOptions = {
	httpOnly: true,
	secure: process.env.NODE_ENV === "production",
	sameSite: "lax",
	path: "/",
	maxAge: SESSION_MAX_AGE,
} as const;
