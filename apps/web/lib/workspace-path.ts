/** Extracts the workspace public id from a localized `/{locale}/w/{id}/…` path. */
export function workspacePublicIdFromPath(pathname: string): string | null {
	return pathname.match(/^\/[^/]+\/w\/([^/]+)(?:\/|$)/)?.[1] ?? null;
}
