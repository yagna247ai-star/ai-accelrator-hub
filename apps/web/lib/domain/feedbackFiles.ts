/**
 * Screenshots on an idea or a report (spec section 4): at most 3, images only, at most 5 MB each, the author's own, already uploaded through
 * the normal upload route (which checks the image signature and scans it) and accepted by servable() (so a file that could not be
 * opened later is refused now). Opened by the author and by admins only (readFile, mayReadFeedbackFile).
 */
import type { Prisma } from '@prisma/client';
import type { Ctx } from '@/lib/server/context';
import { badRequest } from '@/lib/server/errors';
import { LIMITS } from './feedbackCore';
import { servable } from './uploadPolicy';

export type FeedbackKind = 'idea' | 'issue';

export async function attachFiles(tx: Prisma.TransactionClient, ctx: Ctx, kind: FeedbackKind, parentId: string, fileIds: readonly string[] | undefined): Promise<string[]> {
  const ids = [...new Set(fileIds ?? [])];
  if (!ids.length) return [];
  if (ids.length > LIMITS.files) throw badRequest(`Attach at most ${LIMITS.files} screenshots.`);
  const files = await tx.file.findMany({ where: { id: { in: ids }, tenantId: ctx.tenantId, ownerId: ctx.userId } });
  if (files.length !== ids.length) throw badRequest('One of the screenshots could not be found. Upload it again.');
  for (const f of files) {
    if (!f.mime.startsWith('image/')) throw badRequest('Only images can be attached.');
    if (f.avStatus === 'infected') throw badRequest('One of the files did not pass the safety check.');
    if (f.sizeBytes > LIMITS.fileBytes) throw badRequest(`Each screenshot can be at most ${LIMITS.fileBytes / 1048576} MB.`);
    if (!servable({ avStatus: f.avStatus, mime: f.mime, production: process.env.NODE_ENV === 'production' }).ok) throw badRequest('One of the screenshots has not passed the safety check yet. Upload it again.');
    // The upload form tags a file with the kind only (entityType 'idea' or 'issue', no entityId): that is free to bind. Any other tag, or an id of another parent, is not.
    const free = !f.entityType || (f.entityType === kind && (!f.entityId || f.entityId === parentId));
    if (!free) throw badRequest('One of the screenshots is already used somewhere else. Upload it again.');
  }
  await tx.file.updateMany({ where: { id: { in: ids }, tenantId: ctx.tenantId, ownerId: ctx.userId }, data: { entityType: kind, entityId: parentId } });
  await tx.feedbackFile.createMany({ data: ids.map(fileId => ({ kind, parentId, fileId })), skipDuplicates: true });
  return ids;
}

/** Screenshot ids of one or many parents, for the author's and admin's views. */
export async function filesFor(tx: Prisma.TransactionClient | typeof import('@/lib/prisma').prisma, kind: FeedbackKind, parentIds: readonly string[]): Promise<Map<string, string[]>> {
  const rows = parentIds.length ? await tx.feedbackFile.findMany({ where: { kind, parentId: { in: [...parentIds] } }, orderBy: { createdAt: 'asc' }, select: { parentId: true, fileId: true } }) : [];
  const out = new Map<string, string[]>();
  for (const r of rows) out.set(r.parentId, [...(out.get(r.parentId) ?? []), r.fileId]);
  return out;
}
