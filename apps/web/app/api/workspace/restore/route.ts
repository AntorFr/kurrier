import { db, workspaceMembers, workspaces } from "@db";
import { and, eq, or } from "drizzle-orm";
import { type NextRequest, NextResponse } from "next/server";
import { getWorkspaceRedirectUrl, isSignedIn } from "@/lib/actions/auth";
import { updateWorkSpaceContext } from "@/lib/actions/workspace";
import { workspacePublicIdFromPath } from "@/lib/workspace-path";

/**
 * Rebuilds the workspace-context cookies when they are missing while the
 * session is still valid, then resumes the original navigation. proxy.ts sends
 * requests here because pages and layouts cannot write cookies while rendering.
 */
export async function GET(request: NextRequest) {
	const user = await isSignedIn();
	const baseUrl = process.env.WEB_URL || request.url;

	if (!user) {
		return NextResponse.redirect(new URL("/auth/login", baseUrl));
	}

	// Only the path and query of `next` are kept, so it cannot leave this origin.
	const requested = request.nextUrl.searchParams.get("next") || "/";
	const next = new URL(
		URL.canParse(requested, baseUrl) ? requested : "/",
		baseUrl,
	);
	const publicId = workspacePublicIdFromPath(next.pathname);

	if (publicId) {
		const [workspace] = await db
			.select({ id: workspaces.id, publicId: workspaces.publicId })
			.from(workspaces)
			.leftJoin(
				workspaceMembers,
				eq(workspaceMembers.workspaceId, workspaces.id),
			)
			.where(
				and(
					eq(workspaces.publicId, publicId),
					or(
						eq(workspaces.ownerId, user.id),
						eq(workspaceMembers.userId, user.id),
					),
				),
			)
			.limit(1);

		if (workspace) {
			await updateWorkSpaceContext(workspace.publicId, workspace.id, user);

			const target = new URL(baseUrl);
			target.pathname = next.pathname;
			target.search = next.search;
			return NextResponse.redirect(target);
		}
	}

	return NextResponse.redirect(
		new URL(await getWorkspaceRedirectUrl(user), baseUrl),
	);
}
